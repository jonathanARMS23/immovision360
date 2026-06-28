import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ChatDto {
  @IsString()
  @MaxLength(800)
  message: string;

  @IsOptional()
  @IsString()
  roomContext?: string;

  @IsOptional()
  @IsString()
  propertyId?: string;
}
