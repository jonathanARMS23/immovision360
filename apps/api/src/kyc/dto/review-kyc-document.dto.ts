import { ApiProperty } from '@nestjs/swagger';
import { KycDocStatus } from '@prisma/client';
import { IsEnum } from 'class-validator';

export class ReviewKycDocumentDto {
  @ApiProperty({ enum: KycDocStatus, example: KycDocStatus.APPROVED })
  @IsEnum(KycDocStatus)
  status: KycDocStatus;
}
