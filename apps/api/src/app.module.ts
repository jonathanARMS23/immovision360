import { Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AiModule } from './ai/ai.module';
import { ToursModule } from './tours/tours.module';
import { AuthModule } from './auth/auth.module';
import { UserThrottlerGuard } from './common/guards/user-throttler.guard';
import { DealsModule } from './deals/deals.module';
import { InvestmentsModule } from './investments/investments.module';
import { KycModule } from './kyc/kyc.module';
import { ListingsModule } from './listings/listings.module';
import { PrismaModule } from './prisma/prisma.module';
import { SearchModule } from './search/search.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Garde-fou global : 60 req/min par tracker (IP par défaut). Les endpoints
    // sensibles (ex: POST /ai/chat) resserrent la limite via @Throttle.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    PrismaModule,
    AuthModule,
    ListingsModule,
    DealsModule,
    SearchModule,
    InvestmentsModule,
    KycModule,
    AiModule,
    ToursModule,
  ],
  providers: [
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({ whitelist: true, transform: true }),
    },
    {
      provide: APP_GUARD,
      useClass: UserThrottlerGuard,
    },
  ],
})
export class AppModule {}
