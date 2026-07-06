import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ListingStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { StorageBucket } from '../storage/storage.constants';
import { CreateListingDto } from './dto/create-listing.dto';
import { CreateOfferDto } from './dto/create-offer.dto';
import { FilterListingsDto } from './dto/filter-listings.dto';
import { UpdateListingDto } from './dto/update-listing.dto';

/** Types MIME acceptés pour une photo d'annonce + limites. */
const PHOTO_MIME_EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const MAX_PHOTO_SIZE = 5 * 1024 * 1024; // 5 Mo par photo

@Injectable()
export class ListingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async findAll(filters: FilterListingsDto) {
    const {
      type,
      city,
      priceMax,
      surfaceMin,
      rooms,
      sort,
      page = 1,
      limit = 12,
    } = filters;

    const where: Prisma.ListingWhereInput = {
      status: { not: ListingStatus.DRAFT },
    };

    if (type) where.type = type;
    if (city) where.city = { contains: city, mode: 'insensitive' };
    if (priceMax) where.price = { lte: priceMax };
    if (surfaceMin) where.surfaceM2 = { gte: surfaceMin };
    if (rooms) where.rooms = { gte: rooms };

    let orderBy: Prisma.ListingOrderByWithRelationInput = { createdAt: 'desc' };

    if (sort === 'price_asc') orderBy = { price: 'asc' };
    else if (sort === 'price_desc') orderBy = { price: 'desc' };
    else if (sort === 'score') orderBy = { aiScore: 'desc' };

    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      this.prisma.listing.findMany({ where, orderBy, skip, take: limit }),
      this.prisma.listing.count({ where }),
    ]);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findSaved(userId: string) {
    const saved = await this.prisma.savedListing.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      include: { listing: true },
    });

    return { data: saved.map((s) => s.listing) };
  }

  async findSimilar(id: string) {
    const reference = await this.prisma.listing.findFirst({
      where: { id, status: { not: ListingStatus.DRAFT } },
    });
    if (!reference) {
      throw new NotFoundException(`Listing ${id} introuvable`);
    }

    const price = new Prisma.Decimal(reference.price);
    const minPrice = price.mul(0.8);
    const maxPrice = price.mul(1.2);

    const data = await this.prisma.listing.findMany({
      where: {
        id: { not: reference.id },
        city: reference.city,
        status: { not: ListingStatus.DRAFT },
        price: { gte: minPrice, lte: maxPrice },
      },
      orderBy: { createdAt: 'asc' },
      take: 4,
    });

    return { data };
  }

  async findOne(id: string) {
    // Inclut l'agent (owner + son AgentProfile) pour la card agent enrichie de
    // la fiche annonce (B8). Les champs sensibles ne sont pas exposés : on
    // sélectionne uniquement l'identité publique + les métriques agent.
    const listing = await this.prisma.listing.findUnique({
      where: { id },
      include: {
        owner: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
            isVerified: true,
            agentProfile: {
              select: {
                agencyName: true,
                rating: true,
                reviewCount: true,
                salesCount: true,
                avgResponseMinutes: true,
                isVerifiedPro: true,
              },
            },
          },
        },
      },
    });

    if (!listing) {
      throw new NotFoundException(`Listing ${id} introuvable`);
    }

    return listing;
  }

  /**
   * Dépose une offre d'achat sur un bien. Réutilise la table `ContactRequest`
   * (lead) plutôt qu'une table `Offer`/`Transaction` dédiée qui n'existe pas
   * dans le schéma. Le montant est stocké dans `offerAmount`, et un message
   * lisible est généré si l'acheteur n'en fournit pas.
   */
  async createOffer(listingId: string, dto: CreateOfferDto, userId?: string) {
    const listing = await this.findOne(listingId);

    const formattedAmount = new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: 0,
    }).format(dto.offerAmount);

    const message =
      dto.message?.trim() ||
      `Offre d'achat de ${formattedAmount} pour « ${listing.title} ».`;

    return this.prisma.contactRequest.create({
      data: {
        listingId,
        userId: userId ?? null,
        name: dto.name,
        email: dto.email,
        phone: dto.phone ?? null,
        message,
        offerAmount: new Prisma.Decimal(dto.offerAmount),
      },
    });
  }

  /** Biens de l'agent connecté (tous statuts, DRAFT inclus — vue de gestion). */
  async findByAgent(ownerId: string) {
    const data = await this.prisma.listing.findMany({
      where: { ownerId },
      orderBy: { createdAt: 'desc' },
    });
    return { data };
  }

  /**
   * Upload de photos d'annonce vers le bucket public `listings`.
   * Retourne les URLs publiques, destinées à alimenter `images[]` de
   * `POST /listings`. Découplé de la création pour permettre l'upload progressif
   * dans le formulaire multi-étapes de publication (C3).
   */
  async uploadPhotos(
    ownerId: string,
    files: Express.Multer.File[],
  ): Promise<{ urls: string[] }> {
    if (!files || files.length === 0) {
      throw new BadRequestException('Aucun fichier fourni');
    }

    const urls: string[] = [];
    for (const file of files) {
      const ext = PHOTO_MIME_EXTENSION[file.mimetype];
      if (!ext) {
        throw new BadRequestException(
          `Type de fichier non supporté : ${file.mimetype} (attendu: jpeg, png, webp)`,
        );
      }
      if (file.size > MAX_PHOTO_SIZE) {
        throw new BadRequestException('Photo trop lourde (max 5 Mo)');
      }

      const path = `${ownerId}/${randomUUID()}.${ext}`;
      const { path: storagePath } = await this.storage.upload({
        bucket: StorageBucket.LISTINGS,
        path,
        file: file.buffer,
        contentType: file.mimetype,
      });
      urls.push(this.storage.getPublicUrl(StorageBucket.LISTINGS, storagePath));
    }

    return { urls };
  }

  async create(ownerId: string, dto: CreateListingDto) {
    // Mapping explicite DTO -> modèle Prisma :
    // - `surface` -> `surfaceM2`
    // - équipements booléens/compteurs + `priceM2` -> `features` (Json)
    // - `agentId` du body ignoré : l'owner est TOUJOURS l'utilisateur authentifié
    //   (anti-spoofing), cohérent avec le pattern userId-dérivé-du-JWT du projet.
    const {
      surface,
      priceM2,
      parking,
      cellar,
      balcony,
      terrace,
      pool,
      elevator,
      agentId: _agentId,
      images,
      dpe,
      ...rest
    } = dto;

    const features: Prisma.JsonObject = {};
    if (priceM2 !== undefined) features.priceM2 = priceM2;
    if (parking !== undefined) features.parking = parking;
    if (cellar !== undefined) features.cellar = cellar;
    if (balcony !== undefined) features.balcony = balcony;
    if (terrace !== undefined) features.terrace = terrace;
    if (pool !== undefined) features.pool = pool;
    if (elevator !== undefined) features.elevator = elevator;

    const data: Prisma.ListingUncheckedCreateInput = {
      ...rest,
      ownerId,
      surfaceM2: surface,
      images: images ?? [],
      features,
      ...(dpe ? { dpe } : {}),
    };

    return this.prisma.listing.create({ data });
  }

  async update(id: string, dto: UpdateListingDto) {
    await this.findOne(id);

    return this.prisma.listing.update({
      where: { id },
      data: dto,
    });
  }

  async softDelete(id: string) {
    await this.findOne(id);

    return this.prisma.listing.update({
      where: { id },
      data: { status: ListingStatus.DRAFT },
    });
  }

  async save(userId: string, listingId: string) {
    await this.findOne(listingId);

    try {
      return await this.prisma.savedListing.create({
        data: { userId, listingId },
      });
    } catch {
      throw new ConflictException('Bien déjà sauvegardé');
    }
  }

  async unsave(userId: string, listingId: string) {
    const saved = await this.prisma.savedListing.findUnique({
      where: { userId_listingId: { userId, listingId } },
    });

    if (!saved) {
      throw new NotFoundException('Bien non trouvé dans vos favoris');
    }

    return this.prisma.savedListing.delete({
      where: { userId_listingId: { userId, listingId } },
    });
  }
}
