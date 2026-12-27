import { randomUUID } from 'node:crypto';
import type { TrialShop } from '../scripts/trial-shop';
import { deliverySteps, PHONE } from './delivery-steps';
import {
  exampleOrder,
  type FeeBody,
  type Staff,
  type useShopApp,
} from './shop-fixtures';

export type PickupTermsBody = {
  customerName: string;
  customerPhone: string;
  address: string;
  note: string | null;
  pickupAt: string;
};

export type PickupBody = PickupTermsBody & {
  id: string;
  reference: string;
  state: 'requested' | 'at_shop' | 'ordered' | 'cancelled';
  revision: number;
  endedAt: string | null;
  ticketReference: string | null;
  changes: {
    actionId: string;
    kind: 'requested' | 'changed' | 'arrived' | 'cancelled';
    terms: PickupTermsBody | null;
    reason: string | null;
    staffName: string;
    changedAt: string;
  }[];
};

/** What staff agreed with the customer of the example order. */
export const AGREED: PickupTermsBody = {
  customerName: 'Ibu Sari',
  customerPhone: PHONE,
  address: 'Jl. Melati 5',
  note: 'Green gate',
  pickupAt: '2099-12-20T08:00:00.000Z',
};

/** A shop that fetches laundry, and what its staff do with a request. */
export function pickupSteps(context: ReturnType<typeof useShopApp>) {
  const { signInStaff, createShop } = context;
  const { saveSettings } = deliverySteps(context);

  function sendRequest(
    { browser, membership }: Staff,
    terms: object = {},
    actionId: string = randomUUID(),
  ) {
    return browser
      .post('/pickups')
      .send({ actionId, membershipId: membership.id, ...AGREED, ...terms });
  }

  async function request(...input: Parameters<typeof sendRequest>) {
    const response = await sendRequest(...input).expect(201);

    return (response.body as { data: PickupBody }).data;
  }

  function sendStep(
    { browser, membership }: Staff,
    step: 'changes' | 'arrival' | 'cancellation',
    { id, revision }: Pick<PickupBody, 'id' | 'revision'>,
    content: object = {},
    actionId: string = randomUUID(),
  ) {
    return browser.post(`/pickups/${id}/${step}`).send({
      actionId,
      membershipId: membership.id,
      expectedRevision: revision,
      ...content,
    });
  }

  async function takeStep(...input: Parameters<typeof sendStep>) {
    const response = await sendStep(...input).expect(200);

    return (response.body as { data: PickupBody }).data;
  }

  async function listPickups({ browser, membership }: Staff) {
    const response = await browser
      .get('/pickups')
      .query({ membershipId: membership.id })
      .expect(200);

    return (response.body as { data: PickupBody[] }).data;
  }

  /** The shop also delivers, for the same fees. */
  async function openPickupShop(settings: object = {}, shop?: TrialShop) {
    const opened = shop ?? (await createShop());
    const owner = await signInStaff(opened, ['owner']);

    const { fees } = await saveSettings(owner, 0, {
      offersPickup: true,
      ...settings,
    });

    const [near, free] = fees;

    if (!near || !free) {
      throw new Error('The fees were not saved');
    }

    return {
      shop: opened,
      owner,
      staff: await signInStaff(opened, ['counter', 'processing']),
      near,
      free,
    };
  }

  /** The same, with one request. */
  async function openPickup(shop?: TrialShop) {
    const opened = await openPickupShop({}, shop);

    return { ...opened, pickup: await request(opened.staff) };
  }

  /** What the customer collects at the shop, unless it has a delivery. */
  const fetchedOrder = (
    shop: TrialShop,
    { id: pickupId }: Pick<PickupBody, 'id'>,
    fee?: FeeBody,
  ) => ({
    ...exampleOrder(shop),
    customerPhone: PHONE,
    pickup: { pickupId, ...(fee ? { feeId: fee.id } : {}) },
  });

  return {
    sendRequest,
    request,
    sendStep,
    takeStep,
    listPickups,
    openPickupShop,
    openPickup,
    fetchedOrder,
  };
}
