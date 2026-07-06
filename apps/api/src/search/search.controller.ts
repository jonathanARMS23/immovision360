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

  @Get('parse')
  @ApiOperation({
    summary:
      'Parse une requête libre en filtres structurés (B2) sans exécuter la ' +
      'recherche — utile pour afficher les chips de filtres côté frontend',
  })
  @ApiQuery({ name: 'q', required: false, description: 'Requête à parser' })
  parse(@Query() query: SearchQueryDto) {
    return this.searchService.parseQuery(query.q ?? '');
  }
}
