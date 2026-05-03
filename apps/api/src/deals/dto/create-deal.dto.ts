import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DealStatus, DealType } from '@prisma/client';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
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
  irr: number;

  @ApiProperty({ example: 1.8 })
  @IsNumber()
  moic: number;

  @ApiProperty({ example: 36, description: 'Durée en mois' })
  @IsInt()
  duration: number;

  @ApiProperty({ example: 50000 })
  @IsNumber()
  @Min(0)
  minTicket: number;

  @ApiProperty({ example: 5000000 })
  @IsNumber()
  @Min(0)
  totalAmount: number;

  @ApiPropertyOptional({ example: 68, description: 'Pourcentage levé (0-100)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  raisedPct?: number;

  @ApiPropertyOptional({ example: 4, description: 'Score IA (0-5)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(5)
  aiScore?: number;

  @ApiPropertyOptional({ enum: DealStatus, default: DealStatus.OPEN })
  @IsOptional()
  @IsEnum(DealStatus)
  status?: DealStatus;

  @ApiProperty({ example: 'Nexus Développement' })
  @IsString()
  promoteur: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  documents?: object;
}
