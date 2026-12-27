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
import type { RefundMethod } from '../services';
import { MAX_INTEGER, NUL, trim } from '../../../shared/validation';

export class CancelTicketDto {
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

  /** How the money was given back. Only for a ticket that was paid. */
  @IsOptional()
  @IsIn(['cash', 'transfer'] satisfies RefundMethod[])
  refundMethod?: RefundMethod;
}
