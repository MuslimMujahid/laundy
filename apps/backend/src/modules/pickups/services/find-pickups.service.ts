import { Inject, Injectable } from '@nestjs/common';
import type { Pickup, ShopAccess } from '../../../database/entities';
import {
  PICKUP_REPOSITORY,
  type IPickupRepository,
} from '../../../database/interfaces';
import { dayAt } from '../../../shared/calendar';
import { notFound } from '../../../shared/errors';

/** The longest day of any time zone, when its clocks go back. */
const LONGEST_DAY_MS = 25 * 60 * 60_000;

@Injectable()
export class FindPickupsService {
  constructor(
    @Inject(PICKUP_REPOSITORY)
    private readonly pickupRepository: IPickupRepository,
  ) {}

  /** The open requests, and those that ended on the shop's day so far. */
  async current(access: ShopAccess, now = new Date()): Promise<Pickup[]> {
    const { timeZone } = access;
    const today = dayAt(now, timeZone);

    const pickups = await this.pickupRepository.findCurrent(
      access,
      new Date(now.getTime() - LONGEST_DAY_MS),
    );

    return pickups.filter(
      ({ endedAt }) => endedAt === null || dayAt(endedAt, timeZone) === today,
    );
  }

  async one(access: ShopAccess, pickupId: string): Promise<Pickup> {
    const pickup = await this.pickupRepository.find(access, pickupId);

    if (!pickup) {
      throw notFound('This request does not exist');
    }

    return pickup;
  }
}
