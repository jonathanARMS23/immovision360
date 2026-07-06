import { ApiProperty } from '@nestjs/swagger';
import { KycDocType } from '@prisma/client';
import { IsEnum } from 'class-validator';

/**
 * Corps (champ `type`) du multipart `POST /kyc/documents/upload`.
 * Le fichier binaire lui-même est porté par le champ `file` (FileInterceptor),
 * pas par ce DTO.
 */
export class UploadKycDocumentDto {
  @ApiProperty({ enum: KycDocType, example: KycDocType.ID_CARD })
  @IsEnum(KycDocType)
  type: KycDocType;
}
