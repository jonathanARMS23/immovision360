import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateKycDocumentDto } from './dto/create-kyc-document.dto';
import { ReviewKycDocumentDto } from './dto/review-kyc-document.dto';
import { KycService } from './kyc.service';

interface AuthUser {
  id: string;
  email: string;
  role: string;
}

@ApiTags('kyc')
@Controller('kyc')
export class KycController {
  constructor(private readonly kycService: KycService) {}

  @Post('documents')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Soumettre un document KYC' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateKycDocumentDto) {
    return this.kycService.createDocument(user.id, dto);
  }

  @Get('status')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Statut KYC et documents de l’utilisateur connecté' })
  getStatus(@CurrentUser() user: AuthUser) {
    return this.kycService.getStatus(user.id);
  }

  @Patch('documents/:id/review')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Réviser un document KYC (ADMIN)' })
  review(@Param('id') id: string, @Body() dto: ReviewKycDocumentDto) {
    return this.kycService.reviewDocument(id, dto);
  }
}
