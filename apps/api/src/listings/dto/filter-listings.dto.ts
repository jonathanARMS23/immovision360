import { ApiPropertyOptional } from '@nestjs/swagger';
import { ListingType } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export type SortOption = 'price_asc' | 'price_desc' | 'score' | 'relevance';

export class FilterListingsDto {
  @ApiPropertyOptional({ enum: ListingType })
  @IsOptional()
  @IsEnum(ListingType)
  type?: ListingType;

  @ApiPropertyOptional({ example: 'Paris' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ example: 2000000 })
  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsNumber()
  priceMax?: number;

  @ApiPropertyOptional({ example: 50 })
  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsNumber()
  surfaceMin?: number;

  @ApiPropertyOptional({ example: 3 })
  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  rooms?: number;

  @ApiPropertyOptional({
    enum: ['price_asc', 'price_desc', 'score', 'relevance'],
    default: 'relevance',
  })
  @IsOptional()
  @IsString()
  sort?: SortOption;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 12 })
  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
