import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  NotContains,
  ValidateIf,
} from 'class-validator';
import type { TripOutcome } from '../../../database/entities';
import {
  MAX_INTEGER,
  NUL,
  toSingleSpaced,
  toSingleSpacedOptional,
  trim,
} from '../../../shared/validation';

export class DepartDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  expectedRevision!: number;

  /** Someone from `GET /couriers`. */
  @IsOptional()
  @IsUUID()
  courierId?: string;

  /** For anyone else. */
  @Transform(toSingleSpacedOptional)
  @IsOptional()
  @IsString()
  @MaxLength(60)
  @NotContains(NUL)
  courierName?: string;
}

export class EndTripDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  @IsIn(['delivered', 'brought_back'] satisfies TripOutcome['result'][])
  result!: TripOutcome['result'];

  @ValidateIf(({ result }: EndTripDto) => result === 'delivered')
  @Transform(toSingleSpaced)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  @NotContains(NUL)
  receivedBy?: string;

  @ValidateIf(({ result }: EndTripDto) => result === 'brought_back')
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @NotContains(NUL)
  reason?: string;
}
