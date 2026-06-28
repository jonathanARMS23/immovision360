import {
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class RoomInputDto {
  @IsString()
  name: string;

  @IsNumber()
  @Min(0)
  surfaceM2: number;
}

export class SuggestHotspotsDto {
  @IsOptional()
  @IsString()
  panoramaUrl?: string | null;

  @IsString()
  roomName: string;

  @IsString()
  listingDescription: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  existingHotspots?: string[];
}

export class SuggestFloorPlanDto {
  @IsString()
  listingTitle: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RoomInputDto)
  rooms: RoomInputDto[];

  @IsOptional()
  @IsNumber()
  @Min(1)
  floors?: number = 1;

  @IsOptional()
  @IsString()
  style?: string;

  @IsOptional()
  @IsString()
  listingDescription?: string;
}
