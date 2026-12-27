import { randomUUID } from 'node:crypto';
import type { TrialShop } from '../scripts/trial-shop';
import type { PaymentEvidenceInput } from '../src/modules/tickets/services/payment-evidence';
import type { LineChangeKind } from '../src/generated/prisma/client';
import {
  exampleOrder,
  type Staff,
  type TicketBody,
  type useShopApp,
} from './shop-fixtures';

/** Tests that only need a ticket of their own can share a shop. */
export type OpenedShop = { shop: TrialShop; staff: Staff };

export type Preparation = {
  /** Services left in progress. By default every service is ready. */
  unfinished?: string[];
  isPaid?: boolean;
};

/** Takes the example ticket through the steps that a test starts from. */
export function ticketSteps(context: ReturnType<typeof useShopApp>) {
  const { signInStaff, createShop, save } = context;

  /** A new shop, with one person who has both staff roles. */
  async function openShop() {
    const shop = await createShop();

    return { shop, staff: await signInStaff(shop, ['counter', 'processing']) };
  }

  /** Staff save, finish and pay the example, in a new shop if none is given. */
  async function setUp(
    { unfinished = [], isPaid = true }: Preparation = {},
    opened?: OpenedShop,
  ) {
    const { shop, staff } = opened ?? (await openShop());
    const saved = await save(staff, exampleOrder(shop));

    await finishDirectly(saved, unfinished);

    const ticket = isPaid
      ? await pay(staff, saved)
      : await reload(staff, saved);

    return { shop, staff, ticket };
  }

  /** Sets the progress without its history, which these tests don't need. */
  async function finishDirectly({ id }: TicketBody, unfinished: string[]) {
    const { ticket, ticketLine } = context.prisma;
    const readyAt = new Date();

    await context.prisma.$transaction([
      ticketLine.updateMany({
        where: { ticketId: id, label: { notIn: unfinished } },
        data: { progress: 'ready', revision: 3, completedAt: readyAt },
      }),
      ticketLine.updateMany({
        where: { ticketId: id, label: { in: unfinished } },
        data: { progress: 'in_progress', revision: 2 },
      }),
      ticket.update({
        where: { id },
        data: { readyAt: unfinished.length === 0 ? readyAt : null },
      }),
    ]);
  }

  function sendWork(
    { browser, membership }: Staff,
    ticket: TicketBody,
    label: string,
    change: LineChangeKind,
    actionId: string = randomUUID(),
  ) {
    const line = ticket.lines.find((each) => each.label === label);

    return browser
      .post(`/tickets/${ticket.id}/lines/${line?.id}/progress`)
      .send({
        actionId,
        membershipId: membership.id,
        change,
        expectedRevision: line?.revision,
        reason: 'Still damp',
      });
  }

  async function work(...change: Parameters<typeof sendWork>) {
    const response = await sendWork(...change).expect(200);

    return (response.body as { data: TicketBody }).data;
  }

  async function pay(
    { browser, membership }: Staff,
    { id, totalIdr }: TicketBody,
    evidence: PaymentEvidenceInput = { method: 'cash' },
  ): Promise<TicketBody> {
    const response = await browser
      .post(`/tickets/${id}/payment`)
      .send({
        actionId: randomUUID(),
        membershipId: membership.id,
        amountIdr: totalIdr,
        ...evidence,
      })
      .expect(200);

    return (response.body as { data: TicketBody }).data;
  }

  function collect(
    { browser, membership }: Staff,
    { id }: Pick<TicketBody, 'id'>,
    actionId: string = randomUUID(),
  ) {
    return browser
      .post(`/tickets/${id}/collection`)
      .send({ actionId, membershipId: membership.id });
  }

  async function reload(
    { browser }: Staff,
    { reference }: TicketBody,
  ): Promise<TicketBody> {
    const response = await browser
      .get(`/tickets/by-reference/${reference}`)
      .expect(200);

    return (response.body as { data: TicketBody }).data;
  }

  return {
    openShop,
    setUp,
    finishDirectly,
    sendWork,
    work,
    pay,
    collect,
    reload,
  };
}
