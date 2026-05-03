import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { SearchService } from './search.service';

class SearchQueryDto {
  @IsOptional()
  @IsString()
  q?: string;
}

@ApiTags('search')
@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  @ApiOperation({ summary: 'Recherche NLP sur listings et deals' })
  @ApiQuery({ name: 'q', required: false, description: 'Requête de recherche' })
  search(@Query() query: SearchQueryDto) {
    return this.searchService.search(query.q ?? '');
  }
}
