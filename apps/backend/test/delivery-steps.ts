import { randomUUID } from 'node:crypto';
import type { TrialShop } from '../scripts/trial-shop';
import {
  exampleOrder,
  type FeeBody,
  type Staff,
  type TicketBody,
  type useShopApp,
} from './shop-fixtures';
import { ticketSteps } from './ticket-steps';

export type SettingsBody = {
  version: number;
  offersDelivery: boolean;
  offersPickup: boolean;
  fees: FeeBody[];
  savedAt: string | null;
  staffName: string | null;
};

export const NEAR = { name: 'Within 2 km', amountIdr: 10_000 };
export const FREE = { name: 'Next door', amountIdr: 0 };

export const PHONE = '0812 3456 7890';

/** An hour after the example order is promised. */
export const PLANNED = '2099-12-28T08:00:00.000Z';

/** A shop that brings orders home, with an owner and someone who does it all. */
export function deliverySteps(context: ReturnType<typeof useShopApp>) {
  const { signInStaff, createShop, save } = context;
  const { finishDirectly, pay } = ticketSteps(context);

  function sendSettings(
    { browser, membership }: Staff,
    expectedVersion: number,
    settings: object = {},
    actionId: string = randomUUID(),
  ) {
    return browser.post('/delivery-settings').send({
      actionId,
      membershipId: membership.id,
      expectedVersion,
      offersDelivery: true,
      offersPickup: false,
      fees: [NEAR, FREE],
      ...settings,
    });
  }

  async function saveSettings(...input: Parameters<typeof sendSettings>) {
    const response = await sendSettings(...input).expect(201);

    return (response.body as { data: SettingsBody }).data;
  }

  async function openDeliveryShop() {
    const shop = await createShop();
    const owner = await signInStaff(shop, ['owner']);
    const { fees } = await saveSettings(owner, 0);
    const [near, free] = fees;

    if (!near || !free) {
      throw new Error('The fees were not saved');
    }

    return {
      shop,
      owner,
      staff: await signInStaff(shop, ['counter', 'processing']),
      near,
      free,
    };
  }

  const orderTo = (shop: TrialShop, { id: feeId }: FeeBody) => ({
    ...exampleOrder(shop),
    customerPhone: PHONE,
    delivery: {
      address: 'Jl. Melati 5',
      note: 'Green gate',
      deliverAt: PLANNED,
      feeId,
    },
  });

  /** An order for delivery that is paid and ready, in a shop of its own. */
  async function readyToLeave() {
    const opened = await openDeliveryShop();
    const { shop, staff, near } = opened;
    const saved = await save(staff, orderTo(shop, near));

    await finishDirectly(saved, []);

    return { ...opened, ticket: await pay(staff, saved) };
  }

  function sendDelivery(
    { browser, membership }: Staff,
    { id, revision }: Pick<TicketBody, 'id' | 'revision'>,
    change: object,
    actionId: string = randomUUID(),
  ) {
    return browser.post(`/tickets/${id}/delivery`).send({
      actionId,
      membershipId: membership.id,
      expectedRevision: revision,
      ...change,
    });
  }

  async function changeDelivery(...input: Parameters<typeof sendDelivery>) {
    const response = await sendDelivery(...input).expect(200);

    return (response.body as { data: TicketBody }).data;
  }

  function sendDeparture(
    { browser, membership }: Staff,
    { id, revision }: Pick<TicketBody, 'id' | 'revision'>,
    courier: object = { courierName: 'Pak Budi' },
    actionId: string = randomUUID(),
  ) {
    return browser.post(`/tickets/${id}/trips`).send({
      actionId,
      membershipId: membership.id,
      expectedRevision: revision,
      ...courier,
    });
  }

  async function depart(...input: Parameters<typeof sendDeparture>) {
    const response = await sendDeparture(...input).expect(200);

    return (response.body as { data: TicketBody & { isRepeat: boolean } }).data;
  }

  /** How the newest trip ended. */
  function sendResult(
    { browser, membership }: Staff,
    { id, trips }: Pick<TicketBody, 'id' | 'trips'>,
    result: object = { result: 'delivered', receivedBy: 'Bu Tini' },
    actionId: string = randomUUID(),
  ) {
    return browser
      .post(`/tickets/${id}/trips/${trips[0]?.actionId}/result`)
      .send({ actionId, membershipId: membership.id, ...result });
  }

  async function endTrip(...input: Parameters<typeof sendResult>) {
    const response = await sendResult(...input).expect(200);

    return (response.body as { data: TicketBody }).data;
  }

  return {
    sendSettings,
    saveSettings,
    openDeliveryShop,
    orderTo,
    readyToLeave,
    sendDelivery,
    changeDelivery,
    sendDeparture,
    depart,
    sendResult,
    endTrip,
  };
}
