import { Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { SentryGlobalFilter, SentryModule } from '@sentry/nestjs/setup';
import { LoggerModule } from 'nestjs-pino';
import { loggerConfig } from './observability/logger.config';
import { AgentModule } from './agent/agent.module';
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
import { StorageModule } from './storage/storage.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Sentry (F3) — capture des erreurs serveur. No-op si SENTRY_DSN absent
    // (voir src/instrument.ts, importé en tête de main.ts).
    SentryModule.forRoot(),
    // Logs structurés Pino (F3) — contexte requête (méthode, path, durée, userId).
    LoggerModule.forRoot(loggerConfig),
    // Garde-fou global : 60 req/min par tracker (IP par défaut). Les endpoints
    // sensibles (ex: POST /ai/chat) resserrent la limite via @Throttle.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    PrismaModule,
    StorageModule,
    AuthModule,
    ListingsModule,
    AgentModule,
    DealsModule,
    SearchModule,
    InvestmentsModule,
    KycModule,
    AiModule,
    ToursModule,
  ],
  providers: [
    // Filtre global Sentry : capture les exceptions non gérées puis délègue au
    // comportement HTTP par défaut (extends BaseExceptionFilter). No-op d'envoi
    // si Sentry n'est pas initialisé.
    {
      provide: APP_FILTER,
      useClass: SentryGlobalFilter,
    },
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
