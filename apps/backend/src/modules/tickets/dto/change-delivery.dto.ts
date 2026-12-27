import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  NotContains,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { MAX_INTEGER, NUL, trimToOptional } from '../../../shared/validation';
import { DeliveryDto } from './delivery.dto';

export class ChangeDeliveryDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  expectedRevision!: number;

  /** Every value as it should be. Null if the customer collects the order. */
  @ValidateIf((_, value) => value !== null)
  @IsObject()
  @ValidateNested()
  @Type(() => DeliveryDto)
  delivery!: DeliveryDto | null;

  /**
   * Only for laundry that was fetched and that the customer collects. Left out
   * if its fee stays.
   */
  @IsOptional()
  @IsUUID()
  pickupFeeId?: string;

  /** Only for a ticket without a phone number. */
  @Transform(trimToOptional)
  @IsOptional()
  @IsString()
  @NotContains(NUL)
  customerPhone?: string;

  /** Staff made sure that a new address comes from the customer. */
  @IsOptional()
  @IsBoolean()
  isConfirmed?: boolean;
}
