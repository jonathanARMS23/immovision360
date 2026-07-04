import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class CreateInvestmentDto {
  @ApiProperty({ example: 'deal-uuid-here' })
  @IsString()
  dealId: string;

  @ApiProperty({ example: 50000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(10000)
  amount: number;

  @ApiPropertyOptional({ example: 52000 })
  @IsOptional()
  @IsNumber()
  nav?: number;

  @ApiPropertyOptional({ example: 12.5 })
  @IsOptional()
  @IsNumber()
  irr?: number;

  @ApiPropertyOptional({ example: 'Actif' })
  @IsOptional()
  @IsString()
  status?: string;
}
