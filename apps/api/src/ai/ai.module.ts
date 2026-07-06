import { Module } from '@nestjs/common';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { EstimateService } from './estimate.service';
import { MarketAnalysisService } from './market-analysis.service';
import { NlpSearchService } from './nlp-search.service';

@Module({
  controllers: [AiController],
  providers: [
    AiService,
    MarketAnalysisService,
    NlpSearchService,
    EstimateService,
  ],
  exports: [
    AiService,
    MarketAnalysisService,
    NlpSearchService,
    EstimateService,
  ],
})
export class AiModule {}
