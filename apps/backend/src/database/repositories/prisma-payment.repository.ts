import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infra/prisma';
import type { PaymentDay, PhotoRecord, ShopScope } from '../entities';
import type { IPaymentRepository, PaymentDayQuery } from '../interfaces';

const NEWEST_FIRST = [
  { action: { createdAt: 'desc' } },
  { actionId: 'asc' },
] satisfies Prisma.PaymentOrderByWithRelationInput[] &
  Prisma.CancellationOrderByWithRelationInput[];

type DayBounds = { day: string; today: string; start: Date; end: Date };

@Injectable()
export class PrismaPaymentRepository implements IPaymentRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findDay(
    { providerId, shopId }: ShopScope,
    query: PaymentDayQuery,
  ): Promise<PaymentDay> {
    const { day, today, start, end } = await this.findBounds(query);

    const onDay = {
      providerId,
      shopId,
      action: { createdAt: { gte: start, lt: end } },
    };

    const findPayments = this.prisma.payment.findMany({
      where: onDay,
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
      orderBy: NEWEST_FIRST,
    });

    const findRefunds = this.prisma.cancellation.findMany({
      where: { ...onDay, refundMethod: { not: null } },
      select: {
        actionId: true,
        reason: true,
        refundMethod: true,
        ticket: {
          select: {
            reference: true,
            payment: { select: { amountIdr: true } },
          },
        },
        action: {
          select: {
            createdAt: true,
            membershipId: true,
            membership: { select: { user: { select: { name: true } } } },
          },
        },
      },
      orderBy: NEWEST_FIRST,
    });

    // In one snapshot, so that no refund is there without its payment.
    const [payments, refunds] = await this.prisma.$transaction(
      [findPayments, findRefunds],
      { isolationLevel: 'RepeatableRead' },
    );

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
      refunds: refunds.flatMap(({ ticket, action, refundMethod, ...refund }) =>
        refundMethod && ticket.payment
          ? [
              {
                ...refund,
                method: refundMethod,
                amountIdr: ticket.payment.amountIdr,
                reference: ticket.reference,
                membershipId: action.membershipId,
                staffName: action.membership.user.name,
                refundedAt: action.createdAt,
              },
            ]
          : [],
      ),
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
