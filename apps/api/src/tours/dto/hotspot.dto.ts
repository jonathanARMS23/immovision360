import { HotspotType } from '@prisma/client';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PartialType } from '@nestjs/mapped-types';

export class HotspotPositionDto {
  @IsNumber()
  lon: number;

  @IsNumber()
  lat: number;
}

export class CreateHotspotDto {
  @IsString()
  roomId: string;

  @IsEnum(HotspotType)
  type: HotspotType;

  @ValidateNested()
  @Type(() => HotspotPositionDto)
  position: HotspotPositionDto;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsString()
  mediaUrl?: string;

  @IsOptional()
  @IsString()
  linkedRoomId?: string;
}

export class UpdateHotspotDto extends PartialType(CreateHotspotDto) {}
