import { IsInt, IsUUID, Max, Min } from 'class-validator';
import { MAX_INTEGER } from '../../../shared/validation';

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
}
