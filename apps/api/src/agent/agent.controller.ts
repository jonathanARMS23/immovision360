import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ListingsService } from '../listings/listings.service';
import { AgentService } from './agent.service';
import { AgentLeadsQueryDto } from './dto/agent-leads-query.dto';

interface AuthUser {
  id: string;
  email: string;
  role: string;
}

@ApiTags('agent')
@Controller('agent')
export class AgentController {
  constructor(
    private readonly listingsService: ListingsService,
    private readonly agentService: AgentService,
  ) {}

  @Get('listings')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.AGENT, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Biens de l'agent connecté (tous statuts, vue de gestion)",
  })
  findMyListings(@CurrentUser() user: AuthUser) {
    return this.listingsService.findByAgent(user.id);
  }

  @Get('leads')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.AGENT, UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      "Leads reçus sur les annonces de l'agent + agrégats KPI " +
      '(total, par statut, par source, taux de réponse)',
  })
  findMyLeads(
    @CurrentUser() user: AuthUser,
    @Query() query: AgentLeadsQueryDto,
  ) {
    return this.agentService.getLeads(user.id, query.page, query.limit);
  }
}
