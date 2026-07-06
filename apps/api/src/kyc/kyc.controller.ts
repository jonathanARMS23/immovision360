import {
  Body,
  Controller,
  FileTypeValidator,
  Get,
  HttpCode,
  HttpStatus,
  MaxFileSizeValidator,
  Param,
  ParseFilePipe,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateKycDocumentDto } from './dto/create-kyc-document.dto';
import { ReviewKycDocumentDto } from './dto/review-kyc-document.dto';
import { UploadKycDocumentDto } from './dto/upload-kyc-document.dto';
import { KycService } from './kyc.service';

interface AuthUser {
  id: string;
  email: string;
  role: string;
}

/** 10 Mo — pièces d'identité / justificatifs de domicile. */
const MAX_KYC_FILE_SIZE = 10 * 1024 * 1024;
/** MIME types acceptés pour une pièce KYC. */
const KYC_MIME_TYPES = /^(application\/pdf|image\/jpeg|image\/png)$/;

@ApiTags('kyc')
@Controller('kyc')
export class KycController {
  constructor(private readonly kycService: KycService) {}

  @Post('documents')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Soumettre un document KYC par URL (référencement direct)',
  })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateKycDocumentDto) {
    return this.kycService.createDocument(user.id, dto);
  }

  @Post('documents/upload')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({
    summary: 'Uploader un fichier KYC (bucket privé + URL signée)',
  })
  uploadDocument(
    @CurrentUser() user: AuthUser,
    @Body() dto: UploadKycDocumentDto,
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: MAX_KYC_FILE_SIZE }),
          // Validation par magic numbers (contenu réel) en primaire ;
          // `fallbackToMimetype` retombe sur le Content-Type déclaré si la
          // détection ne peut pas s'exécuter (buffer non reconnu, ou import ESM
          // de `file-type` indisponible — cas de Jest sans --experimental-vm-modules).
          new FileTypeValidator({
            fileType: KYC_MIME_TYPES,
            fallbackToMimetype: true,
          }),
        ],
      }),
    )
    file: Express.Multer.File,
  ) {
    return this.kycService.uploadDocument(user.id, dto.type, file);
  }

  @Get('status')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Statut KYC et documents de l’utilisateur connecté',
  })
  getStatus(@CurrentUser() user: AuthUser) {
    return this.kycService.getStatus(user.id);
  }

  @Get('documents/:id/signed-url')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'URL signée pour consulter une pièce KYC lors de la review (ADMIN)',
  })
  getReviewSignedUrl(@Param('id') id: string) {
    return this.kycService.getSignedUrlForReview(id);
  }

  @Patch('documents/:id/review')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Réviser un document KYC (ADMIN)' })
  review(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ReviewKycDocumentDto,
  ) {
    return this.kycService.reviewDocument(id, dto, user.id);
  }
}
