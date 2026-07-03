import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AiService } from './ai.service';
import { ChatDto } from './dto/chat.dto';
import { SuggestHotspotsDto, SuggestFloorPlanDto } from './dto/suggest.dto';

@ApiTags('ai')
@Controller('ai')
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Post('chat')
  @HttpCode(200)
  // Ressource coûteuse (inférence LLM) : 10 req/min par utilisateur (userId si
  // JWT présent, sinon IP — cf. UserThrottlerGuard#getTracker).
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'ARIA — guide IA Ollama (qwen2.5:7b)' })
  chat(@Body() dto: ChatDto) {
    return this.ai.chat(dto);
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
