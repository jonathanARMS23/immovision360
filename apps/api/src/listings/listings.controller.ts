import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CreateListingDto } from './dto/create-listing.dto';
import { FilterListingsDto } from './dto/filter-listings.dto';
import { UpdateListingDto } from './dto/update-listing.dto';
import { ListingsService } from './listings.service';

interface AuthUser {
  id: string;
  email: string;
  role: string;
}

@ApiTags('listings')
@Controller('listings')
export class ListingsController {
  constructor(private readonly listingsService: ListingsService) {}

  @Get()
  @ApiOperation({ summary: 'Lister les biens avec filtres' })
  findAll(@Query() filters: FilterListingsDto) {
    return this.listingsService.findAll(filters);
  }

  @Get('saved')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lister les biens sauvegardés par l\'utilisateur courant' })
  findSaved(@CurrentUser() user: AuthUser) {
    return this.listingsService.findSaved(user.id);
  }

  @Get(':id/similar')
  @ApiOperation({ summary: 'Lister les biens similaires (même ville, prix ±20%)' })
  @ApiParam({ name: 'id', type: String })
  findSimilar(@Param('id') id: string) {
    return this.listingsService.findSimilar(id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Détail d\'un bien' })
  @ApiParam({ name: 'id', type: String })
  findOne(@Param('id') id: string) {
    return this.listingsService.findOne(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Créer un bien (agent/admin)' })
  create(@Body() dto: CreateListingDto) {
    return this.listingsService.create(dto);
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
