import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ListingType } from '@prisma/client';
import {
  IsEmail,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PropertyCondition } from '../market-analysis.service';

/**
 * Caractéristiques d'un bien pour l'estimation ad hoc publique (E1 — /estimate).
 * Aucun `listingId` : le bien n'existe pas en base. La ville (ou le code postal)
 * est supposée fournie par le frontend (Mapbox autocomplete) — pas de géocodage
 * serveur.
 */
export class EstimateDto {
  @ApiProperty({ example: 'Paris', description: 'Ville du bien' })
  @IsString()
  @MaxLength(120)
  city!: string;

  @ApiPropertyOptional({ example: '75011' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  postalCode?: string;

  @ApiPropertyOptional({ example: '12 rue de la Roquette, Paris' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string;

  @ApiPropertyOptional({ enum: ListingType, default: ListingType.SALE })
  @IsOptional()
  @IsEnum(ListingType)
  type?: ListingType;

  @ApiProperty({ example: 75, description: 'Surface en m²' })
  @IsNumber()
  @Min(1)
  @Max(10_000)
  surface!: number;

  @ApiPropertyOptional({ example: 3, description: 'Nombre de pièces' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  rooms?: number;

  @ApiPropertyOptional({
    enum: PropertyCondition,
    default: PropertyCondition.GOOD,
  })
  @IsOptional()
  @IsEnum(PropertyCondition)
  condition?: PropertyCondition;
}

/**
 * Capture de lead d'estimation (E1) : caractéristiques du bien + coordonnées de
 * contact. Persisté comme `ContactRequest` avec `source = ESTIMATE`.
 */
export class EstimateLeadDto extends EstimateDto {
  @ApiProperty({ example: 'Jean Dupont' })
  @IsString()
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 'jean.dupont@example.com' })
  @IsEmail()
  email!: string;

  @ApiPropertyOptional({ example: '+33 6 12 34 56 78' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;
}
