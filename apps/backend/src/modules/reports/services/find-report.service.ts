import { Inject, Injectable } from '@nestjs/common';
import type { ShopAccess } from '../../../database/entities';
import {
  REPORT_REPOSITORY,
  type IReportRepository,
} from '../../../database/interfaces';
import { dayAt } from '../../../shared/calendar';
import { resolvePeriod, type PeriodRequest } from './resolve-period';

/** For each list. An owner who has to look into more has a bigger problem. */
const MOST_LISTED = 100;

@Injectable()
export class FindReportService {
  constructor(
    @Inject(REPORT_REPOSITORY)
    private readonly reportRepository: IReportRepository,
  ) {}

  /** How the shop did in a period. Has no customer names or phone numbers. */
  async find(access: ShopAccess, request: PeriodRequest, now = new Date()) {
    const { timeZone } = access;
    const today = dayAt(now, timeZone);
    const { range, previous } = resolvePeriod(request, today);

    const { notes, ...report } = await this.reportRepository.find(access, {
      now,
      timeZone,
      range,
      previous,
      limit: MOST_LISTED,
    });

    return {
      takenAt: now,
      today,
      ...range,
      previous,
      ...report,
      notes: {
        ...notes,
        items: notes.items.map((note) => ({
          ...note,
          // People may have written a customer's name, which stays at the shop.
          reason: access.computer ? note.reason : null,
        })),
      },
    };
  }
}
