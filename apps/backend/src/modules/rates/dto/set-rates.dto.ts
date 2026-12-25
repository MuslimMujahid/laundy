import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  NotContains,
  ValidateNested,
} from 'class-validator';
import type { ServiceRate } from '../../../database/entities';
import { MAX_INTEGER, NUL, toSingleSpaced } from '../../../shared/validation';

/** Far above any real price. It catches an amount typed with extra zeros. */
const MAX_PRICE_IDR = 10_000_000;

export class PriceDto {
  @IsUUID()
  serviceId!: string;

  /** Whole rupiah for one kilogram or one piece. */
  @IsInt()
  @Min(1)
  @Max(MAX_PRICE_IDR)
  amountIdr!: number;
}

export class NewServiceDto {
  @Transform(toSingleSpaced)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  @NotContains(NUL)
  label!: string;

  @IsEnum(['kg', 'piece'])
  unit!: ServiceRate['unit'];

  @IsInt()
  @Min(1)
  @Max(MAX_PRICE_IDR)
  amountIdr!: number;
}

export class SetRatesDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  /** The version that the page showed, or 0 without any prices. */
  @IsInt()
  @Min(0)
  @Max(MAX_INTEGER)
  expectedVersion!: number;

  /** Every current service that the shop still offers. */
  @IsArray()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => PriceDto)
  prices!: PriceDto[];

  @IsArray()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => NewServiceDto)
  newServices!: NewServiceDto[];
}
