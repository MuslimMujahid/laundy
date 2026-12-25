import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  NotContains,
} from 'class-validator';
import { MAX_INTEGER } from '../services/quote-ticket';
import { NUL, trim } from './text';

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
}
