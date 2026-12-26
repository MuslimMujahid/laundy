import { IsISO8601, IsOptional, IsUUID, Matches } from 'class-validator';

export class SummarizeDayDto {
  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  /** A day on the shop's calendar. Today if there is none. */
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/^20\d{2}-\d{2}-\d{2}$/, {
    message: '$property must be a day such as 2026-12-26',
  })
  day?: string;
}
