import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma';
import type { PaymentDay, PhotoRecord, ShopScope } from '../entities';
import type { IPaymentRepository, PaymentDayQuery } from '../interfaces';

type DayBounds = { day: string; today: string; start: Date; end: Date };

@Injectable()
export class PrismaPaymentRepository implements IPaymentRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findDay(
    { providerId, shopId }: ShopScope,
    query: PaymentDayQuery,
  ): Promise<PaymentDay> {
    const { day, today, start, end } = await this.findBounds(query);

    const payments = await this.prisma.payment.findMany({
      where: {
        providerId,
        shopId,
        action: { createdAt: { gte: start, lt: end } },
      },
      select: {
        actionId: true,
        amountIdr: true,
        method: true,
        photoKey: true,
        missingPhotoReason: true,
        ticket: { select: { reference: true } },
        action: {
          select: {
            createdAt: true,
            membershipId: true,
            check: { select: { actionId: true } },
            membership: { select: { user: { select: { name: true } } } },
          },
        },
      },
      orderBy: [{ action: { createdAt: 'desc' } }, { actionId: 'asc' }],
    });

    return {
      day,
      today,
      payments: payments.map(({ ticket, action, photoKey, ...payment }) => ({
        ...payment,
        reference: ticket.reference,
        hasPhoto: photoKey !== null,
        isFromCheck: action.check !== null,
        membershipId: action.membershipId,
        staffName: action.membership.user.name,
        recordedAt: action.createdAt,
      })),
    };
  }

  async findPhoto(
    { providerId, shopId }: ShopScope,
    actionId: string,
  ): Promise<PhotoRecord | null> {
    const payment = await this.prisma.payment.findFirst({
      where: { providerId, shopId, actionId },
      select: { photoKey: true, photoHash: true },
    });

    // The database refuses one without the other.
    return payment?.photoKey && payment.photoHash
      ? { key: payment.photoKey, hash: payment.photoHash }
      : null;
  }

  /** PostgreSQL knows when each time zone has its midnight. */
  private async findBounds({
    now,
    timeZone,
    day,
  }: PaymentDayQuery): Promise<DayBounds> {
    const [bounds] = await this.prisma.$queryRaw<DayBounds[]>`
      SELECT to_char(day, 'YYYY-MM-DD') AS day,
        to_char(today, 'YYYY-MM-DD') AS today,
        day::timestamp AT TIME ZONE ${timeZone} AS start,
        (day + 1)::timestamp AT TIME ZONE ${timeZone} AS "end"
      FROM (
        SELECT today, coalesce(${day ?? null}::date, today) AS day
        FROM (SELECT (${now}::timestamptz AT TIME ZONE ${timeZone})::date AS today) shop
      ) chosen`;

    if (!bounds) {
      throw new Error('PostgreSQL gave no day');
    }

    return bounds;
  }
}
