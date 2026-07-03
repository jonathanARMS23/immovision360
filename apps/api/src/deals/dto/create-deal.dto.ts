import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DealStatus, DealType } from '@prisma/client';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export class CreateDealDto {
  @ApiProperty({ example: 'Résidence Émeraude - Paris 16ème' })
  @IsString()
  title: string;

  @ApiPropertyOptional({ enum: DealType, default: DealType.RESIDENTIAL })
  @IsOptional()
  @IsEnum(DealType)
  type?: DealType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 12.5 })
  @IsNumber()
  expectedIrr: number;

  @ApiProperty({ example: 1.8 })
  @IsNumber()
  expectedMoic: number;

  @ApiProperty({ example: 36, description: 'Durée en mois' })
  @IsInt()
  durationMonths: number;

  @ApiProperty({ example: 50000 })
  @IsNumber()
  @Min(0)
  minTicket: number;

  @ApiProperty({ example: 5000000 })
  @IsNumber()
  @Min(0)
  targetAmount: number;

  @ApiPropertyOptional({ example: 3400000, description: 'Montant levé' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  raisedAmount?: number;

  @ApiPropertyOptional({ example: 4, description: 'Score IA (0-5)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(5)
  aiDealScore?: number;

  @ApiPropertyOptional({ enum: DealStatus, default: DealStatus.OPEN })
  @IsOptional()
  @IsEnum(DealStatus)
  status?: DealStatus;

  @ApiProperty({ example: '3f2504e0-4f89-41d3-9a0c-0305e82c3301' })
  @IsUUID()
  promoterId: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  documents?: object;
}
