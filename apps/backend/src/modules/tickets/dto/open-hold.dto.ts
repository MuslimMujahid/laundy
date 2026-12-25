import { Transform } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsString,
  IsUUID,
  MaxLength,
  NotContains,
} from 'class-validator';
import type { HoldKind } from '../../../database/entities';
import { NUL, trim } from '../../../shared/validation';

export class OpenHoldDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  @IsIn(['lost_ticket', 'dispute'] satisfies HoldKind[])
  kind!: HoldKind;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @NotContains(NUL)
  reason!: string;
}
