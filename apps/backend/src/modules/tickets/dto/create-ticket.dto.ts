import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  NotContains,
  ValidateNested,
} from 'class-validator';
import { MAX_INTEGER } from '../services/quote-ticket';
import { IsInstant } from './iso-time';
import { NUL, trim, trimToOptional } from './text';

export class CreateTicketLineDto {
  @IsUUID()
  serviceId!: string;

  /** Hundredths of a kilogram, or whole pieces. */
  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  quantity!: number;
}

export class CreateTicketDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  rateListVersion!: number;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @NotContains(NUL)
  customerName!: string;

  @Transform(trimToOptional)
  @IsOptional()
  @IsString()
  @NotContains(NUL)
  customerPhone?: string;

  @IsInstant()
  promisedAt!: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => CreateTicketLineDto)
  lines!: CreateTicketLineDto[];
}
