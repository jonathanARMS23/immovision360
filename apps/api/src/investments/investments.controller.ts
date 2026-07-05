import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { KycGuard } from '../common/guards/kyc.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CreateInvestmentDto } from './dto/create-investment.dto';
import { InvestmentsService } from './investments.service';

interface AuthUser {
  id: string;
  email: string;
  role: string;
}

@ApiTags('investments')
@Controller('investments')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class InvestmentsController {
  constructor(private readonly investmentsService: InvestmentsService) {}

  @Get('my')
  @ApiOperation({ summary: 'Mes investissements' })
  findMy(@CurrentUser() user: AuthUser) {
    return this.investmentsService.findMyInvestments(user.id);
  }

  @Get('portfolio-summary')
  @ApiOperation({ summary: 'KPIs agrégés du portefeuille' })
  portfolioSummary(@CurrentUser() user: AuthUser) {
    return this.investmentsService.getPortfolioSummary(user.id);
  }

  @Get('portfolio-history')
  @ApiOperation({ summary: 'Historique des snapshots du portefeuille' })
  portfolioHistory(@CurrentUser() user: AuthUser) {
    return this.investmentsService.getPortfolioHistory(user.id);
  }

  @Get('upcoming-events')
  @ApiOperation({ summary: 'Prochains événements des deals actifs' })
  upcomingEvents(@CurrentUser() user: AuthUser) {
    return this.investmentsService.getUpcomingEvents(user.id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard, KycGuard)
  @Roles(UserRole.PE_INVESTOR)
  @ApiOperation({ summary: 'Créer un investissement' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateInvestmentDto) {
    return this.investmentsService.create(user.id, dto);
  }
}
