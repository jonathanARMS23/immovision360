import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { CreateSessionDto } from './dto/tour-response.dto';
import type { SessionResponseDto, TourResponseDto } from './dto/tour-response.dto';
import { CreateHotspotDto, UpdateHotspotDto } from './dto/hotspot.dto';
import { ToursService } from './tours.service';

@Controller('tours')
export class ToursController {
  constructor(private readonly toursService: ToursService) {}

  @Get('listing/:listingId')
  getTourByListing(@Param('listingId') listingId: string): Promise<TourResponseDto> {
    return this.toursService.getTourByListingId(listingId);
  }

  /**
   * Public route for the anonymous tour viewer (apps/360/src/app/tour/[listingId]).
   * Only returns tours with status PUBLISHED, 404 otherwise.
   * The editor keeps using GET /tours/listing/:listingId above.
   */
  @Get('listing/:listingId/public')
  getPublishedTourByListing(@Param('listingId') listingId: string): Promise<TourResponseDto> {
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
  createHotspot(@Body() dto: CreateHotspotDto) {
    return this.toursService.createHotspot(dto);
  }

  @Patch('hotspots/:id')
  updateHotspot(
    @Param('id') id: string,
    @Body() dto: UpdateHotspotDto,
  ) {
    return this.toursService.updateHotspot(id, dto);
  }

  @Delete('hotspots/:id')
  @HttpCode(200)
  async deleteHotspot(@Param('id') id: string): Promise<{ success: true }> {
    await this.toursService.deleteHotspot(id);
    return { success: true };
  }

  @Get(':tourId/rooms')
  getRoomsByTour(@Param('tourId') tourId: string) {
    return this.toursService.getRoomsByTour(tourId);
  }
}
