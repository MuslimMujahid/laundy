import { Transform } from 'class-transformer';
import {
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
  IsInstant,
  MAX_INTEGER,
  NUL,
  toSingleSpaced,
  toSingleSpacedOptional,
  trim,
} from '../../../shared/validation';

export class FindPickupsDto {
  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;
}

export class RequestPickupDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @NotContains(NUL)
  customerName!: string;

  /** Whoever goes there has to be able to call. */
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @NotContains(NUL)
  customerPhone!: string;

  @Transform(toSingleSpaced)
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  @NotContains(NUL)
  address!: string;

  /** How to find it. */
  @Transform(toSingleSpacedOptional)
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @NotContains(NUL)
  note?: string;

  @IsInstant()
  pickupAt!: string;
}

/** Every value as it should be. */
export class ChangePickupDto extends RequestPickupDto {
  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  expectedRevision!: number;
}

export class ReceivePickupDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  expectedRevision!: number;
}

export class CancelPickupDto extends ReceivePickupDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @NotContains(NUL)
  reason!: string;
}
