import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { DealsService } from './deals.service';
import { CreateDealDto } from './dto/create-deal.dto';
import { FilterDealsDto } from './dto/filter-deals.dto';

@ApiTags('deals')
@Controller('deals')
export class DealsController {
  constructor(private readonly dealsService: DealsService) {}

  @Get()
  @ApiOperation({ summary: 'Lister les deals PE' })
  findAll(@Query() filters: FilterDealsDto) {
    return this.dealsService.findAll(filters);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Détail d\'un deal PE' })
  @ApiParam({ name: 'id', type: String })
  findOne(@Param('id') id: string) {
    return this.dealsService.findOne(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Créer un deal PE (admin)' })
  create(@Body() dto: CreateDealDto) {
    return this.dealsService.create(dto);
  }
}
