import { ApiProperty } from '@nestjs/swagger';
import { KycDocType } from '@prisma/client';
import { IsEnum, IsNotEmpty, IsUrl } from 'class-validator';

export class CreateKycDocumentDto {
  @ApiProperty({ enum: KycDocType, example: KycDocType.ID_CARD })
  @IsEnum(KycDocType)
  type: KycDocType;

  @ApiProperty({ example: 'https://storage.example.com/id-card.png' })
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @IsNotEmpty()
  fileUrl: string;
}
