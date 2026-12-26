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
} from 'class-validator';
import type { PaymentMethod } from '../../../database/entities';
import { MAX_INTEGER, NUL, trim } from '../../../shared/validation';

export class RecordPaymentDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  /** What staff confirmed they received, in whole rupiah. */
  @IsInt()
  @Min(0)
  @Max(MAX_INTEGER)
  amountIdr!: number;

  @IsIn(['cash', 'transfer', 'qris'] satisfies PaymentMethod[])
  method!: PaymentMethod;

  /** What the customer's screen showed, as a JPEG picture in Base64. */
  @IsOptional()
  @IsString()
  photo?: string;

  /** Why there is no photo of a transfer or QRIS payment. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @NotContains(NUL)
  missingPhotoReason?: string;
}
