import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  NotContains,
} from 'class-validator';
import {
  IsDay,
  MAX_INTEGER,
  NUL,
  toSingleSpaced,
} from '../../../shared/validation';

/** Far above any real discount. It catches an amount typed with extra zeros. */
const MAX_DISCOUNT_IDR = 10_000_000;

export class CreatePromoDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  @Transform(toSingleSpaced)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  @NotContains(NUL)
  name!: string;

  /** Either this or `amountIdr`. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  percent?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_DISCOUNT_IDR)
  amountIdr?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  minimumIdr?: number;

  /** The services that it applies to. Empty for the whole order. */
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  serviceIds!: string[];

  @IsOptional()
  @IsDay()
  firstDay?: string;

  @IsOptional()
  @IsDay()
  lastDay?: string;
}
