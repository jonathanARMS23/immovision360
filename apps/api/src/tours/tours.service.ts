import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateSessionDto,
  HotspotPosition,
  HotspotResponseDto,
  RoomResponseDto,
  SessionResponseDto,
  TourResponseDto,
} from './dto/tour-response.dto';

@Injectable()
export class ToursService {
  constructor(private readonly prisma: PrismaService) {}

  async getTourByListingId(listingId: string): Promise<TourResponseDto> {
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

    if (!tour) throw new NotFoundException(`Tour not found for listing ${listingId}`);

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
      type: room.type as RoomResponseDto['type'],
      surfaceM2: room.surfaceM2 ? Number(room.surfaceM2) : null,
      orderIndex: room.orderIndex,
      panoramaUrl: room.panoramaUrl,
      thumbnailUrl: room.thumbnailUrl,
      description: room.description,
      hotspots: room.hotspots.map((hs): HotspotResponseDto => ({
        id: hs.id,
        type: hs.type as HotspotResponseDto['type'],
        position: hs.position as unknown as HotspotPosition,
        title: hs.title,
        content: hs.content,
        mediaUrl: hs.mediaUrl,
        linkedRoomId: hs.linkedRoomId,
      })),
    }));

    return {
      id: tour.id,
      title: tour.title,
      type: tour.type as TourResponseDto['type'],
      status: tour.status as TourResponseDto['status'],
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
    const tour = await this.prisma.virtualTour.findUnique({ where: { id: tourId } });
    if (!tour) throw new NotFoundException(`Tour ${tourId} not found`);

    const session = await this.prisma.tourSession.create({
      data: {
        tourId,
        userId: userId ?? null,
        visitorProfile: (dto.visitorProfile ?? {}) as unknown as Record<string, never>,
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
}
