import { Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_PIPE } from '@nestjs/core';
import { AiModule } from './ai/ai.module';
import { ToursModule } from './tours/tours.module';
import { AuthModule } from './auth/auth.module';
import { DealsModule } from './deals/deals.module';
import { InvestmentsModule } from './investments/investments.module';
import { ListingsModule } from './listings/listings.module';
import { PrismaModule } from './prisma/prisma.module';
import { SearchModule } from './search/search.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    ListingsModule,
    DealsModule,
    SearchModule,
    InvestmentsModule,
    AiModule,
    ToursModule,
  ],
  providers: [
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({ whitelist: true, transform: true }),
    },
  ],
})
export class AppModule {}
