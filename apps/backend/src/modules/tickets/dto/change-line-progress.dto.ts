import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  NotContains,
  ValidateIf,
} from 'class-validator';
import type { LineChangeKind } from '../../../database/entities';
import { MAX_INTEGER } from '../services/quote-ticket';
import { NUL, trim } from './text';

export class ChangeLineProgressDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  @IsIn(['start', 'finish', 'reopen'] satisfies LineChangeKind[])
  change!: LineChangeKind;

  /** The line's revision that the change is based on. */
  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  expectedRevision!: number;

  /** Why the line is reopened. Ignored for other changes. */
  @ValidateIf(({ change }: ChangeLineProgressDto) => change === 'reopen')
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @NotContains(NUL)
  reason?: string;
}
