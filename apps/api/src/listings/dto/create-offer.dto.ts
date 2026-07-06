import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

/**
 * Payload d'une offre d'achat déposée depuis le formulaire inline de la fiche
 * annonce (B7). Une offre est persistée comme un `ContactRequest` (lead) avec
 * un `offerAmount` renseigné — pas de table `Offer`/`Transaction` dédiée, voir
 * docs/features/b7-inline-offer-form.md.
 */
export class CreateOfferDto {
  @ApiProperty({ example: 1200000, description: 'Montant proposé en euros' })
  @IsNumber()
  @Min(1)
  offerAmount: number;

  @ApiProperty({ example: 'Jean Dupont' })
  @IsString()
  @MaxLength(120)
  name: string;

  @ApiProperty({ example: 'jean.dupont@example.com' })
  @IsEmail()
  email: string;

  @ApiPropertyOptional({ example: '+33 6 12 34 56 78' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({ example: 'Offre soumise à obtention du prêt.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  message?: string;
}
