import { Module } from '@nestjs/common';
import { ListingsModule } from '../listings/listings.module';
import { AgentController } from './agent.controller';
import { AgentService } from './agent.service';

/**
 * Espace agent : endpoints de gestion réservés au rôle AGENT.
 * Réutilise `ListingsService` (exporté par `ListingsModule`) + `AgentService`
 * pour les leads/KPIs (PrismaService est global).
 */
@Module({
  imports: [ListingsModule],
  controllers: [AgentController],
  providers: [AgentService],
})
export class AgentModule {}
