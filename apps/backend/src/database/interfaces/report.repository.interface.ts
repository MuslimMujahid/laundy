import type { DayRange, ShopReport, ShopScope } from '../entities';

export type ReportQuery = {
  now: Date;
  timeZone: string;
  range: DayRange;
  /** What the range is compared with. */
  previous: DayRange;
  /** The most tickets or notes in each list. Totals count all of them. */
  limit: number;
};

export interface IReportRepository {
  /** Days go from midnight to midnight on the shop's clock. */
  find(scope: ShopScope, query: ReportQuery): Promise<ShopReport>;
}

export const REPORT_REPOSITORY = Symbol('IReportRepository');
