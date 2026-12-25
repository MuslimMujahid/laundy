import { Transform } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  NotContains,
} from 'class-validator';
import type { HoldProof } from '../../../database/entities';
import { NUL, trim } from '../../../shared/validation';

export class ResolveHoldDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  /** What the owner saw, or how the dispute was settled. */
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @NotContains(NUL)
  note!: string;

  /** What shows that this is the customer. Only for a lost ticket. */
  @IsOptional()
  @IsIn(['ticket_copy', 'phone_check'] satisfies HoldProof[])
  proof?: HoldProof;
}
