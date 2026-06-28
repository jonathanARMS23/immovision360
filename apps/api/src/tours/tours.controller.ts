import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { CreateSessionDto } from './dto/tour-response.dto';
import type { SessionResponseDto, TourResponseDto } from './dto/tour-response.dto';
import { ToursService } from './tours.service';

@Controller('tours')
export class ToursController {
  constructor(private readonly toursService: ToursService) {}

  @Get('listing/:listingId')
  getTourByListing(@Param('listingId') listingId: string): Promise<TourResponseDto> {
    return this.toursService.getTourByListingId(listingId);
  }

  @Post(':tourId/sessions')
  createSession(
    @Param('tourId') tourId: string,
    @Body() dto: CreateSessionDto,
  ): Promise<SessionResponseDto> {
    return this.toursService.createSession(tourId, dto);
  }
}
