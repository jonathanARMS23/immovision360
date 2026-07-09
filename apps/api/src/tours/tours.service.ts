import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateSessionDto,
  HotspotPosition,
  HotspotResponseDto,
  RoomResponseDto,
  SessionResponseDto,
  TourResponseDto,
} from './dto/tour-response.dto';
import { CreateHotspotDto, UpdateHotspotDto } from './dto/hotspot.dto';

/**
 * Acteur authentifié qui déclenche une mutation de tour. On ne dépend que de
 * l'`id` et du `role` restitués par `JwtStrategy` dans `req.user`
 * (cf. @CurrentUser()), suffisants pour vérifier la propriété.
 */
export interface TourActor {
  id: string;
  role: UserRole;
}

@Injectable()
export class ToursService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Vérifie que l'utilisateur courant possède la ressource (via l'ownerId du
   * Listing rattaché au tour) ou qu'il est ADMIN. Sinon lève un 403 Forbidden,
   * cohérent avec le pattern RolesGuard/@Roles du projet (403, pas 404).
   */
  private assertOwner(ownerId: string, user: TourActor): void {
    if (user.role === UserRole.ADMIN) return;
    if (ownerId !== user.id) {
      throw new ForbiddenException(
        "Vous n'êtes pas propriétaire de cette ressource",
      );
    }
  }

  /**
   * Résout la chaîne de propriété Room -> VirtualTour -> Listing -> ownerId et
   * vérifie que `user` en est propriétaire (ou ADMIN).
   */
  private async assertRoomOwnership(
    roomId: string,
    user: TourActor,
  ): Promise<void> {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      select: {
        tour: { select: { listing: { select: { ownerId: true } } } },
      },
    });
    if (!room) throw new NotFoundException(`Room ${roomId} not found`);
    this.assertOwner(room.tour.listing.ownerId, user);
  }

  async getTourByListingId(listingId: string): Promise<TourResponseDto> {
    return this.buildTourResponse(listingId);
  }

  /**
   * Public-facing variant consumed by the anonymous tour viewer
   * (apps/360/src/app/tour/[listingId]). Only tours with status
   * PUBLISHED are visible; anything else (DRAFT, PROCESSING, ARCHIVED)
   * is treated as not found so anonymous visitors cannot see
   * unpublished content.
   *
   * The internal editor (apps/360/src/app/editor/[listingId]) must
   * keep using getTourByListingId above, which is status-agnostic.
   */
  async getPublishedTourByListingId(
    listingId: string,
  ): Promise<TourResponseDto> {
    return this.buildTourResponse(listingId, { requirePublished: true });
  }

  private async buildTourResponse(
    listingId: string,
    options?: { requirePublished?: boolean },
  ): Promise<TourResponseDto> {
    const tour = await this.prisma.virtualTour.findUnique({
      where: { listingId },
      include: {
        rooms: {
          orderBy: { orderIndex: 'asc' },
          include: {
            hotspots: { orderBy: { type: 'asc' } },
          },
        },
      },
    });

    if (!tour)
      throw new NotFoundException(`Tour not found for listing ${listingId}`);

    if (options?.requirePublished && tour.status !== 'PUBLISHED') {
      throw new NotFoundException(`Tour not found for listing ${listingId}`);
    }

    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      select: {
        id: true,
        title: true,
        price: true,
        surfaceM2: true,
        city: true,
        district: true,
        address: true,
        aiScore: true,
        features: true,
        images: true,
      },
    });

    if (!listing) throw new NotFoundException(`Listing ${listingId} not found`);

    const rooms: RoomResponseDto[] = tour.rooms.map((room) => ({
      id: room.id,
      name: room.name,
      type: room.type,
      surfaceM2: room.surfaceM2 ? Number(room.surfaceM2) : null,
      orderIndex: room.orderIndex,
      panoramaUrl: room.panoramaUrl,
      thumbnailUrl: room.thumbnailUrl,
      description: room.description,
      hotspots: room.hotspots.map(
        (hs): HotspotResponseDto => ({
          id: hs.id,
          type: hs.type,
          position: hs.position as unknown as HotspotPosition,
          title: hs.title,
          content: hs.content,
          mediaUrl: hs.mediaUrl,
          linkedRoomId: hs.linkedRoomId,
        }),
      ),
    }));

    return {
      id: tour.id,
      title: tour.title,
      type: tour.type,
      status: tour.status,
      listing: {
        id: listing.id,
        title: listing.title,
        price: Number(listing.price),
        surfaceM2: Number(listing.surfaceM2),
        city: listing.city,
        district: listing.district,
        address: listing.address ?? '',
        aiScore: listing.aiScore ? Number(listing.aiScore) : null,
        features: (listing.features as Record<string, unknown>) ?? {},
        images: listing.images,
      },
      rooms,
    };
  }

  async createSession(
    tourId: string,
    dto: CreateSessionDto,
    userId?: string,
  ): Promise<SessionResponseDto> {
    const tour = await this.prisma.virtualTour.findUnique({
      where: { id: tourId },
    });
    if (!tour) throw new NotFoundException(`Tour ${tourId} not found`);

    const session = await this.prisma.tourSession.create({
      data: {
        tourId,
        userId: userId ?? null,
        visitorProfile: (dto.visitorProfile ?? {}) as unknown as Record<
          string,
          never
        >,
        roomsVisited: [],
      },
    });

    return {
      id: session.id,
      tourId: session.tourId,
      visitorToken: session.visitorToken,
      startedAt: session.startedAt.toISOString(),
    };
  }

  async createHotspot(dto: CreateHotspotDto, user: TourActor) {
    await this.assertRoomOwnership(dto.roomId, user);

    const position: Prisma.InputJsonValue = {
      lon: dto.position.lon,
      lat: dto.position.lat,
    };

    return this.prisma.hotspot.create({
      data: {
        roomId: dto.roomId,
        type: dto.type,
        position,
        title: dto.title ?? '',
        content: dto.content ?? '',
        mediaUrl: dto.mediaUrl ?? null,
        linkedRoomId: dto.linkedRoomId ?? null,
      },
    });
  }

  async updateHotspot(id: string, dto: UpdateHotspotDto, user: TourActor) {
    const existing = await this.prisma.hotspot.findUnique({
      where: { id },
      select: {
        id: true,
        roomId: true,
        position: true,
        room: {
          select: {
            tour: { select: { listing: { select: { ownerId: true } } } },
          },
        },
      },
    });
    if (!existing) throw new NotFoundException(`Hotspot ${id} not found`);

    this.assertOwner(existing.room.tour.listing.ownerId, user);

    // Empêche de déplacer un hotspot vers une room appartenant à un autre agent.
    if (dto.roomId !== undefined && dto.roomId !== existing.roomId) {
      await this.assertRoomOwnership(dto.roomId, user);
    }

    const data: Prisma.HotspotUpdateInput = {};

    if (dto.roomId !== undefined) data.room = { connect: { id: dto.roomId } };
    if (dto.type !== undefined) data.type = dto.type;
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.content !== undefined) data.content = dto.content;
    if (dto.mediaUrl !== undefined) data.mediaUrl = dto.mediaUrl;
    if (dto.linkedRoomId !== undefined) {
      data.linkedRoom = dto.linkedRoomId
        ? { connect: { id: dto.linkedRoomId } }
        : { disconnect: true };
    }

    if (dto.position !== undefined) {
      const currentPosition = existing.position as { lon: number; lat: number };
      const position: Prisma.InputJsonValue = {
        lon: dto.position.lon ?? currentPosition.lon,
        lat: dto.position.lat ?? currentPosition.lat,
      };
      data.position = position;
    }

    return this.prisma.hotspot.update({ where: { id }, data });
  }

  async deleteHotspot(id: string, user: TourActor): Promise<void> {
    const existing = await this.prisma.hotspot.findUnique({
      where: { id },
      select: {
        id: true,
        room: {
          select: {
            tour: { select: { listing: { select: { ownerId: true } } } },
          },
        },
      },
    });
    if (!existing) throw new NotFoundException(`Hotspot ${id} not found`);

    this.assertOwner(existing.room.tour.listing.ownerId, user);

    await this.prisma.hotspot.delete({ where: { id } });
  }

  async getRoomsByTour(tourId: string) {
    const tour = await this.prisma.virtualTour.findUnique({
      where: { id: tourId },
    });
    if (!tour) throw new NotFoundException(`Tour ${tourId} not found`);

    return this.prisma.room.findMany({
      where: { tourId },
      orderBy: { orderIndex: 'asc' },
      include: {
        hotspots: { orderBy: { type: 'asc' } },
      },
    });
  }
}
