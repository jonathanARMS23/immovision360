import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { DpeRating, ListingStatus, ListingType } from '@prisma/client';

export class CreateListingDto {
  @ApiProperty({ example: 'Appartement haussmannien - Paris 8ème' })
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 1250000 })
  @IsNumber()
  @Min(0)
  price: number;

  @ApiPropertyOptional({ example: 12500 })
  @IsOptional()
  @IsNumber()
  priceM2?: number;

  @ApiProperty({ example: 'Paris' })
  @IsString()
  city: string;

  @ApiPropertyOptional({ example: '8ème arrondissement' })
  @IsOptional()
  @IsString()
  district?: string;

  @ApiProperty({ example: 100 })
  @IsNumber()
  @Min(1)
  surface: number;

  @ApiProperty({ example: 4 })
  @IsInt()
  @Min(1)
  rooms: number;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(0)
  bedrooms: number;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(0)
  bathrooms?: number;

  @ApiPropertyOptional({ example: 3 })
  @IsOptional()
  @IsInt()
  floor?: number;

  @ApiPropertyOptional({ example: 6 })
  @IsOptional()
  @IsInt()
  totalFloors?: number;

  @ApiPropertyOptional({ enum: DpeRating, example: DpeRating.B })
  @IsOptional()
  @IsEnum(DpeRating)
  dpe?: DpeRating;

  @ApiPropertyOptional({ example: 8.5 })
  @IsOptional()
  @IsNumber()
  aiScore?: number;

  @ApiPropertyOptional({ example: 48.8566 })
  @IsOptional()
  @IsNumber()
  lat?: number;

  @ApiPropertyOptional({ example: 2.3522 })
  @IsOptional()
  @IsNumber()
  lng?: number;

  @ApiPropertyOptional({ enum: ListingType, default: ListingType.SALE })
  @IsOptional()
  @IsEnum(ListingType)
  type?: ListingType;

  @ApiPropertyOptional({ enum: ListingStatus, default: ListingStatus.ACTIVE })
  @IsOptional()
  @IsEnum(ListingStatus)
  status?: ListingStatus;

  @ApiPropertyOptional({ example: 'Coup de coeur' })
  @IsOptional()
  @IsString()
  badge?: string;

  @ApiPropertyOptional({ example: 1890 })
  @IsOptional()
  @IsInt()
  yearBuilt?: number;

  @ApiPropertyOptional({ example: 2020 })
  @IsOptional()
  @IsInt()
  yearRenovated?: number;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  parking?: number;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  cellar?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  balcony?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  terrace?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  pool?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  elevator?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  agentId?: string;
}
