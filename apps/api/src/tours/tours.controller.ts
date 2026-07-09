import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CreateSessionDto } from './dto/tour-response.dto';
import type {
  SessionResponseDto,
  TourResponseDto,
} from './dto/tour-response.dto';
import { CreateHotspotDto, UpdateHotspotDto } from './dto/hotspot.dto';
import { ToursService } from './tours.service';
import { UserRole } from '@prisma/client';

interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
}

@Controller('tours')
export class ToursController {
  constructor(private readonly toursService: ToursService) {}

  @Get('listing/:listingId')
  getTourByListing(
    @Param('listingId') listingId: string,
  ): Promise<TourResponseDto> {
    return this.toursService.getTourByListingId(listingId);
  }

  /**
   * Public route for the anonymous tour viewer (apps/360/src/app/tour/[listingId]).
   * Only returns tours with status PUBLISHED, 404 otherwise.
   * The editor keeps using GET /tours/listing/:listingId above.
   */
  @Get('listing/:listingId/public')
  getPublishedTourByListing(
    @Param('listingId') listingId: string,
  ): Promise<TourResponseDto> {
    return this.toursService.getPublishedTourByListingId(listingId);
  }

  @Post(':tourId/sessions')
  createSession(
    @Param('tourId') tourId: string,
    @Body() dto: CreateSessionDto,
  ): Promise<SessionResponseDto> {
    return this.toursService.createSession(tourId, dto);
  }

  @Post('hotspots')
  @UseGuards(JwtAuthGuard)
  createHotspot(@Body() dto: CreateHotspotDto, @CurrentUser() user: AuthUser) {
    return this.toursService.createHotspot(dto, user);
  }

  @Patch('hotspots/:id')
  @UseGuards(JwtAuthGuard)
  updateHotspot(
    @Param('id') id: string,
    @Body() dto: UpdateHotspotDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.toursService.updateHotspot(id, dto, user);
  }

  @Delete('hotspots/:id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  async deleteHotspot(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<{ success: true }> {
    await this.toursService.deleteHotspot(id, user);
    return { success: true };
  }

  @Get(':tourId/rooms')
  getRoomsByTour(@Param('tourId') tourId: string) {
    return this.toursService.getRoomsByTour(tourId);
  }
}
