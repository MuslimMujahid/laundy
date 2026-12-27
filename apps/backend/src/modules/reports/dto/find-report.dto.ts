import { applyDecorators } from '@nestjs/common';
import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsUUID,
  Matches,
  ValidateIf,
} from 'class-validator';

export const PERIODS = ['day', 'week', 'month', 'custom'] as const;

export type Period = (typeof PERIODS)[number];

/** On the shop's calendar, such as 2026-12-26. */
const IsDay = () =>
  applyDecorators(
    IsISO8601({ strict: true }),
    Matches(/^20\d{2}-\d{2}-\d{2}$/, {
      message: '$property must be a day such as 2026-12-26',
    }),
  );

export class FindReportDto {
  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  @IsIn(PERIODS)
  period: Period = 'month';

  /** A day inside the period. Today if there is none. */
  @IsOptional()
  @IsDay()
  day?: string;

  /** Only for the period `custom`, and needed there. */
  @ValidateIf(({ period }: FindReportDto) => period === 'custom')
  @IsDay()
  from?: string;

  @ValidateIf(({ period }: FindReportDto) => period === 'custom')
  @IsDay()
  to?: string;
}
