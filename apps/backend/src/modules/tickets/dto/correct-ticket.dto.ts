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
  MaxLength,
  Min,
  NotContains,
  ValidateNested,
} from 'class-validator';
import { MAX_INTEGER } from '../services/quote-ticket';
import { IsInstant } from './iso-time';
import { NUL, trim, trimToOptional } from './text';

export class CorrectedLineDto {
  @IsUUID()
  lineId!: string;

  /** Hundredths of a kilogram, or whole pieces. */
  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  quantity!: number;
}

/** Every value as it should be, whether it changes or not. */
export class CorrectTicketDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  expectedRevision!: number;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @NotContains(NUL)
  reason!: string;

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
  @Type(() => CorrectedLineDto)
  lines!: CorrectedLineDto[];
}
