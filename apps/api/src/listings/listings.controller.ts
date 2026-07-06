import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { MarketAnalysisService } from '../ai/market-analysis.service';
import { CreateListingDto } from './dto/create-listing.dto';
import { CreateOfferDto } from './dto/create-offer.dto';
import { FilterListingsDto } from './dto/filter-listings.dto';
import { UpdateListingDto } from './dto/update-listing.dto';
import { ListingsService } from './listings.service';

interface AuthUser {
  id: string;
  email: string;
  role: string;
}

/** Nombre max de photos par upload. */
const MAX_PHOTOS_PER_UPLOAD = 20;

@ApiTags('listings')
@Controller('listings')
export class ListingsController {
  constructor(
    private readonly listingsService: ListingsService,
    private readonly marketAnalysis: MarketAnalysisService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Lister les biens avec filtres' })
  findAll(@Query() filters: FilterListingsDto) {
    return this.listingsService.findAll(filters);
  }

  @Get('saved')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Lister les biens sauvegardés par l'utilisateur courant",
  })
  findSaved(@CurrentUser() user: AuthUser) {
    return this.listingsService.findSaved(user.id);
  }

  @Get(':id/similar')
  @ApiOperation({
    summary: 'Lister les biens similaires (même ville, prix ±20%)',
  })
  @ApiParam({ name: 'id', type: String })
  findSimilar(@Param('id') id: string) {
    return this.listingsService.findSimilar(id);
  }

  @Get(':id/market-analysis')
  @ApiOperation({
    summary:
      'Analyse de marché IA enrichie (B5) : estimation, rendement locatif, ' +
      'délai de vente quartier, 3 comparables, prix/m² vs quartier, sparkline 12 mois',
  })
  @ApiParam({ name: 'id', type: String })
  getMarketAnalysis(@Param('id') id: string) {
    return this.marketAnalysis.analyze(id);
  }

  @Get(':id')
  @ApiOperation({ summary: "Détail d'un bien" })
  @ApiParam({ name: 'id', type: String })
  findOne(@Param('id') id: string) {
    return this.listingsService.findOne(id);
  }

  @Post(':id/offer')
  @ApiOperation({
    summary: "Déposer une offre d'achat sur un bien (formulaire inline B7)",
  })
  @ApiParam({ name: 'id', type: String })
  createOffer(@Param('id') listingId: string, @Body() dto: CreateOfferDto) {
    // Endpoint public : une offre peut être déposée sans compte (userId reste
    // null, cohérent avec ContactRequest.userId optionnel).
    return this.listingsService.createOffer(listingId, dto);
  }

  @Post('photos')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.AGENT, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('files', MAX_PHOTOS_PER_UPLOAD))
  @ApiOperation({
    summary: "Uploader des photos d'annonce (AGENT) → URLs publiques",
  })
  uploadPhotos(
    @CurrentUser() user: AuthUser,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.listingsService.uploadPhotos(user.id, files);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.AGENT, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Créer un bien (AGENT) — ownerId dérivé du JWT' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateListingDto) {
    return this.listingsService.create(user.id, dto);
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Modifier un bien' })
  @ApiParam({ name: 'id', type: String })
  update(@Param('id') id: string, @Body() dto: UpdateListingDto) {
    return this.listingsService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Supprimer (soft delete) un bien' })
  @ApiParam({ name: 'id', type: String })
  remove(@Param('id') id: string) {
    return this.listingsService.softDelete(id);
  }

  @Post(':id/save')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Sauvegarder un bien en favoris' })
  @ApiParam({ name: 'id', type: String })
  save(@Param('id') listingId: string, @CurrentUser() user: AuthUser) {
    return this.listingsService.save(user.id, listingId);
  }

  @Delete(':id/save')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retirer un bien des favoris' })
  @ApiParam({ name: 'id', type: String })
  unsave(@Param('id') listingId: string, @CurrentUser() user: AuthUser) {
    return this.listingsService.unsave(user.id, listingId);
  }
}
