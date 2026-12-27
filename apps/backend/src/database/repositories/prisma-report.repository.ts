import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infra/prisma';
import type {
  DayRange,
  FeeTotal,
  LateDelivery,
  LateTicket,
  MoneyFlow,
  MoneyTotal,
  OrderTotal,
  PaymentMethod,
  PromoTotal,
  ReportNote,
  ServiceTotal,
  ShopReport,
  ShopScope,
  StaffNotes,
  UnpaidTicket,
} from '../entities';
import type { IReportRepository, ReportQuery } from '../interfaces';

type Db = Prisma.TransactionClient;

/** From the first midnight up to, and without, the last one. */
type Bounds = { start: Date; end: Date };

type MoneyRow = {
  day: string;
  method: PaymentMethod | null;
  isRefund: boolean;
  count: number;
  amountIdr: number;
};

const NO_MONEY: MoneyTotal = { count: 0, amountIdr: 0 };

const add = (a: MoneyTotal, b: MoneyTotal): MoneyTotal => ({
  count: a.count + b.count,
  amountIdr: a.amountIdr + b.amountIdr,
});

function addUp(rows: MoneyRow[]): MoneyFlow {
  const sum = (isRefund: boolean) =>
    rows.filter((row) => row.isRefund === isRefund).reduce(add, NO_MONEY);

  return { received: sum(false), refunded: sum(true) };
}

/** Adds up the rows of each key, in the order in which the keys appear. */
function groupBy<TKey>(rows: MoneyRow[], keyOf: (row: MoneyRow) => TKey) {
  return [...new Set(rows.map(keyOf))].map((key) => ({
    key,
    ...addUp(rows.filter((row) => keyOf(row) === key)),
  }));
}

/** PostgreSQL knows when each time zone has its midnight. */
async function findBounds(
  db: Db,
  { from, to }: DayRange,
  timeZone: string,
): Promise<Bounds> {
  const [bounds] = await db.$queryRaw<Bounds[]>`
    SELECT ${from}::date::timestamp AT TIME ZONE ${timeZone} AS "start",
      (${to}::date + 1)::timestamp AT TIME ZONE ${timeZone} AS "end"
  `;

  if (!bounds) {
    throw new Error('PostgreSQL gave no bounds');
  }

  return bounds;
}

/**
 * Sums are cast to a floating-point number, which holds whole rupiah exactly
 * up to nine quadrillion.
 */
function findMoney(
  db: Db,
  { providerId, shopId }: ShopScope,
  { start, end }: Bounds,
  timeZone: string,
): Promise<MoneyRow[]> {
  return db.$queryRaw<MoneyRow[]>`
    SELECT to_char("at" AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS "day",
      "method", "isRefund",
      count(*)::int AS "count", sum("amountIdr")::float8 AS "amountIdr"
    FROM (
      SELECT action."createdAt" AS "at", payment."method", false AS "isRefund",
        payment."amountIdr"
      FROM "payment" payment
      JOIN "action" action USING ("shopId", "actionId")
      WHERE payment."providerId" = ${providerId}::uuid
        AND payment."shopId" = ${shopId}::uuid
        AND action."createdAt" >= ${start} AND action."createdAt" < ${end}
      UNION ALL
      SELECT action."createdAt", cancellation."refundMethod", true,
        payment."amountIdr"
      FROM "cancellation" cancellation
      JOIN "action" action USING ("shopId", "actionId")
      JOIN "payment" payment ON payment."shopId" = cancellation."shopId"
        AND payment."ticketId" = cancellation."ticketId"
      WHERE cancellation."providerId" = ${providerId}::uuid
        AND cancellation."shopId" = ${shopId}::uuid
        AND cancellation."refundMethod" IS NOT NULL
        AND action."createdAt" >= ${start} AND action."createdAt" < ${end}
    ) money
    GROUP BY 1, 2, 3
    ORDER BY 1, 2
  `;
}

type OrderCounts = OrderTotal & { cancelled: number; cancelledIdr: number };

async function findOrders(
  db: Db,
  { providerId, shopId }: ShopScope,
  { start, end }: Bounds,
): Promise<{ kept: OrderTotal; cancelled: OrderTotal }> {
  const [row] = await db.$queryRaw<OrderCounts[]>`
    SELECT count(*) FILTER (WHERE "cancelledAt" IS NULL)::int AS "count",
      coalesce(sum("totalIdr") FILTER (WHERE "cancelledAt" IS NULL),
        0)::float8 AS "valueIdr",
      count("cancelledAt")::int AS "cancelled",
      coalesce(sum("totalIdr") FILTER (WHERE "cancelledAt" IS NOT NULL),
        0)::float8 AS "cancelledIdr"
    FROM "ticket"
    WHERE "providerId" = ${providerId}::uuid AND "shopId" = ${shopId}::uuid
      AND "intakeAt" >= ${start} AND "intakeAt" < ${end}
  `;

  if (!row) {
    throw new Error('PostgreSQL gave no counts');
  }

  return {
    kept: { count: row.count, valueIdr: row.valueIdr },
    cancelled: { count: row.cancelled, valueIdr: row.cancelledIdr },
  };
}

function findServices(
  db: Db,
  { providerId, shopId }: ShopScope,
  { start, end }: Bounds,
): Promise<ServiceTotal[]> {
  return db.$queryRaw<ServiceTotal[]>`
    SELECT line."serviceId", line."label", line."unit",
      count(DISTINCT line."ticketId")::int AS "count",
      sum(line."quantity")::float8 AS "quantity",
      sum(line."amountIdr")::float8 AS "amountIdr"
    FROM "ticket_line" line
    JOIN "ticket" ticket ON ticket."id" = line."ticketId"
    WHERE ticket."providerId" = ${providerId}::uuid
      AND ticket."shopId" = ${shopId}::uuid
      AND ticket."cancelledAt" IS NULL
      AND ticket."intakeAt" >= ${start} AND ticket."intakeAt" < ${end}
    GROUP BY 1, 2, 3
    ORDER BY "amountIdr" DESC, line."label", line."serviceId"
  `;
}

async function findDiscounts(
  db: Db,
  { providerId, shopId }: ShopScope,
  { start, end }: Bounds,
): Promise<ShopReport['orders']['discounts']> {
  const promos = await db.$queryRaw<PromoTotal[]>`
    SELECT promo."id" AS "promoId", promo."name",
      count(*)::int AS "count", sum(ticket."discountIdr")::float8 AS "amountIdr"
    FROM "ticket" ticket
    JOIN "promo" promo ON promo."id" = ticket."promoId"
    WHERE ticket."providerId" = ${providerId}::uuid
      AND ticket."shopId" = ${shopId}::uuid
      AND ticket."cancelledAt" IS NULL AND ticket."discountIdr" > 0
      AND ticket."intakeAt" >= ${start} AND ticket."intakeAt" < ${end}
    GROUP BY 1, 2
    ORDER BY "amountIdr" DESC, promo."name", promo."id"
  `;

  return { ...promos.reduce(add, NO_MONEY), promos };
}

async function findFees(
  db: Db,
  { providerId, shopId }: ShopScope,
  { start, end }: Bounds,
): Promise<ShopReport['orders']['fees']> {
  // Every version of the settings has its own fees, also if nothing changed.
  const names = await db.$queryRaw<FeeTotal[]>`
    SELECT fee."name",
      count(*)::int AS "count", sum(fee."amountIdr")::float8 AS "amountIdr"
    FROM "ticket" ticket
    JOIN "delivery_fee" fee ON fee."id" = ticket."deliveryFeeId"
    WHERE ticket."providerId" = ${providerId}::uuid
      AND ticket."shopId" = ${shopId}::uuid
      AND ticket."cancelledAt" IS NULL
      AND ticket."intakeAt" >= ${start} AND ticket."intakeAt" < ${end}
    GROUP BY 1
    ORDER BY "amountIdr" DESC, fee."name"
  `;

  return { ...names.reduce(add, NO_MONEY), names };
}

type UnpaidRow = OrderTotal & {
  isReady: boolean;
  age: keyof ShopReport['unpaid']['ages'];
};

async function findUnpaid(
  db: Db,
  { providerId, shopId }: ShopScope,
  { now, timeZone, limit }: ReportQuery,
): Promise<ShopReport['unpaid']> {
  const unpaid = Prisma.sql`
    SELECT ticket."reference", ticket."totalIdr", ticket."intakeAt",
      (${now}::timestamptz AT TIME ZONE ${timeZone})::date
        - (ticket."intakeAt" AT TIME ZONE ${timeZone})::date AS "ageDays",
      ticket."readyAt" IS NOT NULL AS "isReady",
      ticket."recoveryId" IS NOT NULL AS "isUnchecked"
    FROM "ticket" ticket
    WHERE ticket."providerId" = ${providerId}::uuid
      AND ticket."shopId" = ${shopId}::uuid
      AND ticket."cancelledAt" IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM "payment" payment
        WHERE payment."shopId" = ticket."shopId"
          AND payment."ticketId" = ticket."id"
      )
  `;

  const rows = await db.$queryRaw<UnpaidRow[]>`
    SELECT "isReady",
      CASE WHEN "ageDays" <= 7 THEN 'upTo7'
        WHEN "ageDays" <= 30 THEN 'upTo30'
        ELSE 'older' END AS "age",
      count(*)::int AS "count", sum("totalIdr")::float8 AS "valueIdr"
    FROM (${unpaid}) unpaid
    GROUP BY 1, 2
  `;

  const tickets = await db.$queryRaw<UnpaidTicket[]>`
    SELECT * FROM (${unpaid}) unpaid
    ORDER BY "intakeAt", "reference"
    LIMIT ${limit}
  `;

  const sum = (isIncluded: (row: UnpaidRow) => boolean) =>
    rows.filter(isIncluded).reduce<OrderTotal>(
      (total, row) => ({
        count: total.count + row.count,
        valueIdr: total.valueIdr + row.valueIdr,
      }),
      { count: 0, valueIdr: 0 },
    );

  return {
    total: sum(() => true),
    ready: sum(({ isReady }) => isReady),
    ages: {
      upTo7: sum(({ age }) => age === 'upTo7'),
      upTo30: sum(({ age }) => age === 'upTo30'),
      older: sum(({ age }) => age === 'older'),
    },
    tickets,
  };
}

async function findPromises(
  db: Db,
  { providerId, shopId }: ShopScope,
  { start, end }: Bounds,
  { now, limit }: ReportQuery,
): Promise<ShopReport['promises']> {
  // A check after a restore only knows that the order had been handed over. The
  // ready time that it saved is that of the check.
  const promised = Prisma.sql`
    SELECT ticket."reference", ticket."promisedAt", ticket."readyAt",
      CASE
        WHEN ticket."readyAt" IS NULL AND ticket."recoveryId" IS NOT NULL
          OR EXISTS (
            SELECT 1 FROM "ticket_check" done
            JOIN "action" action USING ("shopId", "actionId")
            WHERE done."shopId" = ticket."shopId"
              AND done."ticketId" = ticket."id"
              AND done."result" = 'handed_over'
              AND action."createdAt" = ticket."readyAt"
          ) THEN 'unknown'
        WHEN coalesce(ticket."readyAt", ${now}::timestamptz)
          > ticket."promisedAt" THEN 'late'
        WHEN ticket."readyAt" IS NULL THEN 'open'
        ELSE 'inTime'
      END AS "result",
      EXISTS (
        SELECT 1 FROM "correction" correction
        WHERE correction."shopId" = ticket."shopId"
          AND correction."ticketId" = ticket."id"
          AND correction."promisedAtBefore" <> correction."promisedAtAfter"
      ) AS "isChanged"
    FROM "ticket" ticket
    WHERE ticket."providerId" = ${providerId}::uuid
      AND ticket."shopId" = ${shopId}::uuid
      AND ticket."cancelledAt" IS NULL
      AND ticket."promisedAt" >= ${start} AND ticket."promisedAt" < ${end}
  `;

  const [counts] = await db.$queryRaw<
    Omit<ShopReport['promises'], 'tickets'>[]
  >`
    SELECT
      count(*) FILTER (WHERE "result" = 'inTime')::int AS "inTime",
      count(*) FILTER (WHERE "result" = 'late')::int AS "late",
      count(*) FILTER (WHERE "result" = 'open')::int AS "open",
      count(*) FILTER (WHERE "result" = 'unknown')::int AS "unknown",
      count(*) FILTER (WHERE "isChanged")::int AS "changed",
      round(extract(epoch FROM avg("readyAt" - "promisedAt")
        FILTER (WHERE "result" = 'late')) * 1000)::float8 AS "averageLateMs"
    FROM (${promised}) promised
  `;

  if (!counts) {
    throw new Error('PostgreSQL gave no counts');
  }

  const tickets = await db.$queryRaw<LateTicket[]>`
    SELECT "reference", "promisedAt", "readyAt"
    FROM (${promised}) promised
    WHERE "result" = 'late'
    ORDER BY coalesce("readyAt", ${now}::timestamptz) - "promisedAt" DESC,
      "reference"
    LIMIT ${limit}
  `;

  return { ...counts, tickets };
}

async function findDeliveries(
  db: Db,
  { providerId, shopId }: ShopScope,
  { start, end }: Bounds,
  { now, limit }: ReportQuery,
): Promise<ShopReport['deliveries']> {
  // As with promises, a check only knows that the order had been handed over.
  const planned = Prisma.sql`
    SELECT ticket."reference", ticket."deliverAt",
      ticket."collectedAt" AS "deliveredAt",
      CASE
        WHEN ticket."collectedAt" IS NULL AND ticket."recoveryId" IS NOT NULL
          OR EXISTS (
            SELECT 1 FROM "ticket_check" done
            WHERE done."shopId" = ticket."shopId"
              AND done."ticketId" = ticket."id"
              AND done."result" = 'handed_over'
          ) THEN 'unknown'
        WHEN coalesce(ticket."collectedAt", ${now}::timestamptz)
          > ticket."deliverAt" THEN 'late'
        WHEN ticket."collectedAt" IS NULL THEN 'open'
        ELSE 'inTime'
      END AS "result"
    FROM "ticket" ticket
    WHERE ticket."providerId" = ${providerId}::uuid
      AND ticket."shopId" = ${shopId}::uuid
      AND ticket."cancelledAt" IS NULL
      AND ticket."deliverAt" >= ${start} AND ticket."deliverAt" < ${end}
  `;

  const [counts] = await db.$queryRaw<
    Omit<ShopReport['deliveries'], 'tickets'>[]
  >`
    SELECT
      count(*) FILTER (WHERE "result" = 'inTime')::int AS "inTime",
      count(*) FILTER (WHERE "result" = 'late')::int AS "late",
      count(*) FILTER (WHERE "result" = 'open')::int AS "open",
      count(*) FILTER (WHERE "result" = 'unknown')::int AS "unknown"
    FROM (${planned}) planned
  `;

  if (!counts) {
    throw new Error('PostgreSQL gave no counts');
  }

  const tickets = await db.$queryRaw<LateDelivery[]>`
    SELECT "reference", "deliverAt", "deliveredAt"
    FROM (${planned}) planned
    WHERE "result" = 'late'
    ORDER BY coalesce("deliveredAt", ${now}::timestamptz) - "deliverAt" DESC,
      "reference"
    LIMIT ${limit}
  `;

  return { ...counts, tickets };
}

async function findNotes(
  db: Db,
  { providerId, shopId }: ShopScope,
  { start, end }: Bounds,
  { limit }: ReportQuery,
): Promise<ShopReport['notes']> {
  const notes = Prisma.sql`
    SELECT noted.*, action."createdAt" AS "notedAt", action."membershipId",
      person."name" AS "staffName", ticket."reference"
    FROM (
      SELECT cancellation."shopId", cancellation."actionId",
        'cancellation' AS "kind", cancellation."reason",
        CASE WHEN cancellation."refundMethod" IS NOT NULL
          THEN payment."amountIdr" END AS "amountIdr",
        NULL::int AS "beforeIdr"
      FROM "cancellation" cancellation
      LEFT JOIN "payment" payment
        ON payment."shopId" = cancellation."shopId"
        AND payment."ticketId" = cancellation."ticketId"
      UNION ALL
      SELECT "shopId", "actionId", 'correction', "reason", "totalIdrAfter",
        "totalIdrBefore"
      FROM "correction"
      UNION ALL
      SELECT "shopId", "actionId", 'missing_photo', "missingPhotoReason",
        "amountIdr", NULL
      FROM "payment"
      WHERE "missingPhotoReason" IS NOT NULL
      UNION ALL
      SELECT intake."shopId", intake."actionId", 'discount', NULL,
        discounted."discountIdr", NULL
      FROM "action" intake
      JOIN "ticket" discounted ON discounted."id" = intake."ticketId"
      WHERE intake."kind" = 'ticket.create' AND discounted."discountIdr" > 0
        AND discounted."cancelledAt" IS NULL
      UNION ALL
      SELECT "shopId", "actionId", 'delivery', NULL, "totalIdrAfter",
        "totalIdrBefore"
      FROM "delivery_change"
      WHERE "totalIdrBefore" <> "totalIdrAfter"
    ) noted
    JOIN "action" action USING ("shopId", "actionId")
    JOIN "ticket" ticket ON ticket."id" = action."ticketId"
    JOIN "membership" membership ON membership."id" = action."membershipId"
    JOIN "user" person ON person."id" = membership."userId"
    WHERE action."providerId" = ${providerId}::uuid
      AND action."shopId" = ${shopId}::uuid
      AND action."createdAt" >= ${start} AND action."createdAt" < ${end}
  `;

  const staff = await db.$queryRaw<StaffNotes[]>`
    SELECT "membershipId", "staffName",
      count(*) FILTER (WHERE "kind" = 'cancellation')::int AS "cancellations",
      coalesce(sum("amountIdr") FILTER (WHERE "kind" = 'cancellation'),
        0)::float8 AS "refundedIdr",
      count(*) FILTER (WHERE "kind" = 'correction')::int AS "corrections",
      count(*) FILTER (WHERE "kind" = 'missing_photo')::int AS "missingPhotos",
      count(*) FILTER (WHERE "kind" = 'discount')::int AS "discounts",
      coalesce(sum("amountIdr") FILTER (WHERE "kind" = 'discount'),
        0)::float8 AS "discountIdr",
      count(*) FILTER (WHERE "kind" = 'delivery')::int AS "deliveries"
    FROM (${notes}) notes
    GROUP BY 1, 2
    ORDER BY "staffName", "membershipId"
  `;

  const items = await db.$queryRaw<ReportNote[]>`
    SELECT "actionId", "kind", "reference", "membershipId", "staffName",
      "notedAt", "reason", "amountIdr", "beforeIdr"
    FROM (${notes}) notes
    ORDER BY "notedAt" DESC, "actionId", "kind"
    LIMIT ${limit}
  `;

  return {
    count: staff.reduce(
      (sum, one) =>
        sum +
        one.cancellations +
        one.corrections +
        one.missingPhotos +
        one.discounts +
        one.deliveries,
      0,
    ),
    staff,
    items,
  };
}

@Injectable()
export class PrismaReportRepository implements IReportRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** In one snapshot, so that all the numbers agree. */
  find(scope: ShopScope, query: ReportQuery): Promise<ShopReport> {
    const { range, previous, timeZone } = query;

    return this.prisma.$transaction(
      async (db) => {
        const bounds = await findBounds(db, range, timeZone);
        const previousBounds = await findBounds(db, previous, timeZone);
        const money = await findMoney(db, scope, bounds, timeZone);
        const orders = await findOrders(db, scope, bounds);

        return {
          money: {
            ...addUp(money),
            previous: addUp(
              await findMoney(db, scope, previousBounds, timeZone),
            ),
            methods: groupBy(money, ({ method }) => method).map(
              ({ key, ...flow }) => ({ method: key, ...flow }),
            ),
            days: groupBy(money, ({ day }) => day).map(({ key, ...flow }) => ({
              day: key,
              ...flow,
            })),
          },
          orders: {
            ...orders.kept,
            previous: (await findOrders(db, scope, previousBounds)).kept,
            cancelled: orders.cancelled,
            services: await findServices(db, scope, bounds),
            discounts: await findDiscounts(db, scope, bounds),
            fees: await findFees(db, scope, bounds),
          },
          unpaid: await findUnpaid(db, scope, query),
          promises: await findPromises(db, scope, bounds, query),
          deliveries: await findDeliveries(db, scope, bounds, query),
          notes: await findNotes(db, scope, bounds, query),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}
