import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AiService } from './ai.service';
import { EstimateService } from './estimate.service';
import { ChatDto } from './dto/chat.dto';
import { EstimateDto, EstimateLeadDto } from './dto/estimate.dto';
import { SuggestHotspotsDto, SuggestFloorPlanDto } from './dto/suggest.dto';

@ApiTags('ai')
@Controller('ai')
export class AiController {
  constructor(
    private readonly ai: AiService,
    private readonly estimateService: EstimateService,
  ) {}

  @Post('chat')
  @HttpCode(200)
  // Ressource coûteuse (inférence LLM) : 10 req/min par utilisateur (userId si
  // JWT présent, sinon IP — cf. UserThrottlerGuard#getTracker).
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'ARIA — guide IA Ollama (qwen2.5:7b)' })
  chat(@Body() dto: ChatDto) {
    return this.ai.chat(dto);
  }

  @Post('estimate')
  @HttpCode(200)
  // Endpoint PUBLIC (lead-gen, sans compte) + inférence Ollama possible :
  // 10 req/min par IP/utilisateur pour limiter l'abus (cf. UserThrottlerGuard).
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Estimation IA instantanée d’un bien saisi ad hoc (public, style Zestimate) ' +
      '— fourchette de prix + disclaimer, sans capture de données personnelles',
  })
  estimate(@Body() dto: EstimateDto) {
    return this.estimateService.estimate(dto);
  }

  @Post('estimate/lead')
  @HttpCode(201)
  // Écriture d'un lead : limite plus stricte que l'estimation seule.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Capture d’un lead d’estimation (public) : coordonnées + caractéristiques ' +
      '→ ContactRequest source=ESTIMATE transmis aux agents',
  })
  captureEstimateLead(@Body() dto: EstimateLeadDto) {
    return this.estimateService.captureLead(dto);
  }

  @Post('suggest-hotspots')
  @HttpCode(200)
  @ApiOperation({ summary: 'Suggest 3-5 hotspots for a 360° panorama room' })
  suggestHotspots(@Body() dto: SuggestHotspotsDto) {
    return this.ai.suggestHotspots(dto);
  }

  @Post('suggest-floorplan')
  @HttpCode(200)
  @ApiOperation({ summary: 'Generate a floor plan room layout as JSON' })
  async suggestFloorPlan(@Body() dto: SuggestFloorPlanDto) {
    const rooms = await this.ai.suggestFloorPlan(dto);
    return { rooms };
  }
}
