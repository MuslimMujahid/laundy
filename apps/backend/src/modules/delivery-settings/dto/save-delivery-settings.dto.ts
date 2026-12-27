import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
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
import { MAX_INTEGER, NUL, toSingleSpaced } from '../../../shared/validation';

/** Far above any real fee. It catches an amount typed with extra zeros. */
const MAX_FEE_IDR = 1_000_000;

export class DeliveryFeeDto {
  @Transform(toSingleSpaced)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  @NotContains(NUL)
  name!: string;

  /** 0 for free. */
  @IsInt()
  @Min(0)
  @Max(MAX_FEE_IDR)
  amountIdr!: number;
}

export class SaveDeliverySettingsDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  /** The version that the page showed, or 0 before the first one. */
  @IsInt()
  @Min(0)
  @Max(MAX_INTEGER)
  expectedVersion!: number;

  @IsBoolean()
  offersDelivery!: boolean;

  @IsBoolean()
  offersPickup!: boolean;

  @IsArray()
  @ArrayMaxSize(20)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => DeliveryFeeDto)
  fees!: DeliveryFeeDto[];
}
