import { randomUUID } from 'node:crypto';
import type { TrialShop } from '../scripts/trial-shop';
import type { PrismaClient } from '../src/generated/prisma/client';
import { toPhoneDigits } from '../src/modules/tickets/services/phone-digits';

export const FUTURE = '2099-12-28T14:00:00+07:00';

export type NewTicket = {
  reference?: string;
  customerName?: string;
  customerPhone?: string;
  intakeAt?: string;
  promisedAt?: string;
  /** Makes every service ready at this time. */
  readyAt?: string;
};

/** Inserts tickets directly, because intake refuses times in the past. */
export async function insertTickets(
  prisma: PrismaClient,
  { shop, serviceIds }: TrialShop,
  tickets: NewTicket[],
) {
  const scope = { providerId: shop.providerId, shopId: shop.id };

  const rates = await prisma.rate.findMany({
    where: {
      ...scope,
      serviceId: { in: [serviceIds.bedCover, serviceIds.cuciSetrika] },
    },
    include: { service: true },
    orderBy: { service: { label: 'asc' } },
  });

  const rows = tickets.map((ticket, index) => ({
    ...scope,
    id: randomUUID(),
    reference: ticket.reference ?? `T-${index + 1}`,
    customerName: ticket.customerName ?? 'Ibu Sari',
    customerPhone: ticket.customerPhone,
    customerPhoneDigits: toPhoneDigits(ticket.customerPhone ?? ''),
    intakeAt: ticket.intakeAt ?? '2026-01-02T09:00:00+07:00',
    promisedAt: ticket.promisedAt ?? FUTURE,
    readyAt: ticket.readyAt,
    timeZone: shop.timeZone,
    totalIdr: 32_000,
    actionId: randomUUID(),
  }));

  await prisma.ticket.createMany({ data: rows });

  await prisma.ticketLine.createMany({
    data: rows.flatMap(({ id: ticketId, readyAt }) =>
      rates.map(({ id: rateId, serviceId, service, amountIdr }, position) => ({
        ...scope,
        ticketId,
        serviceId,
        rateId,
        position,
        label: service.label,
        unit: service.unit,
        quantity: service.unit === 'kg' ? 100 : 1,
        unitPriceIdr: amountIdr,
        amountIdr,
        progress: readyAt ? ('ready' as const) : ('received' as const),
        completedAt: readyAt,
      })),
    ),
  });
}
