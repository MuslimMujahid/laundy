import { IsIn, IsOptional, IsUUID, ValidateIf } from 'class-validator';
import { IsDay } from '../../../shared/validation';

export const PERIODS = ['day', 'week', 'month', 'custom'] as const;

export type Period = (typeof PERIODS)[number];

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
