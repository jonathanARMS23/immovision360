import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AiService } from './ai.service';
import { ChatDto } from './dto/chat.dto';

@ApiTags('ai')
@Controller('ai')
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Post('chat')
  @HttpCode(200)
  @ApiOperation({ summary: 'ARIA — guide IA Ollama (qwen2.5:7b)' })
  chat(@Body() dto: ChatDto) {
    return this.ai.chat(dto);
  }
}
