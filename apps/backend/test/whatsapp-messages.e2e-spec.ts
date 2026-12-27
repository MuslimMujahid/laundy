import { fakeGowa } from './fake-gowa';
import { randomUUID } from 'node:crypto';
import type { TrialShop } from '../scripts/trial-shop';
import { SendMessagesService } from '../src/modules/messages/services';
import {
  exampleOrder,
  useShopApp,
  type Staff,
  type TicketBody,
} from './shop-fixtures';
import { ticketSteps } from './ticket-steps';

const NUMBER = '6281234567890';
const ORDER = { customerPhone: '0812 3456 7890', whatsappUpdates: true };

type Shop = { shop: TrialShop; staff: Staff };

describe('WhatsApp messages (e2e)', () => {
  const context = useShopApp();
  const { createShop, signInStaff, save } = context;
  const { work, pay, collect, reload } = ticketSteps(context);

  afterAll(() => fakeGowa.close());

  async function openShop({ isOn = true } = {}): Promise<Shop> {
    const shop = await createShop();

    if (isOn) {
      await context.prisma.shop.update({
        where: { id: shop.shop.id },
        data: { whatsappSince: new Date() },
      });
    }

    return {
      shop,
      staff: await signInStaff(shop, ['counter', 'processing', 'owner']),
    };
  }

  /** An order with a single service, so that one press makes it ready. */
  const orderFor = ({ shop }: Shop, more: object = {}) => ({
    ...exampleOrder(shop),
    actionId: randomUUID(),
    lines: [{ serviceId: shop.serviceIds.bedCover, quantity: 1 }],
    ...ORDER,
    ...more,
  });

  const takeIn = (opened: Shop, more: object = {}) =>
    save(opened.staff, orderFor(opened, more));

  async function finish({ staff }: Shop, ticket: TicketBody) {
    const started = await work(staff, ticket, 'Bed Cover', 'start');

    return work(staff, started, 'Bed Cover', 'finish');
  }

  const reopen = ({ staff }: Shop, ticket: TicketBody) =>
    work(staff, ticket, 'Bed Cover', 'reopen');

  /** Also sends what earlier runs of these tests left behind. */
  async function sendAll() {
    while (await context.app.get(SendMessagesService).sendNext()) {
      // The next one.
    }
  }

  const sentBy = ({ shop }: Shop) => fakeGowa.sentBy(shop.shop.id);
  const attemptsBy = ({ shop }: Shop) => fakeGowa.attemptsBy(shop.shop.id);

  /** What each message was about, told by its text. */
  const textsBy = (opened: Shop) =>
    sentBy(opened).map(({ phone, message }) => ({
      phone,
      about: /sudah siap diambil|pembayaran|sudah kami terima/.exec(
        message,
      )?.[0],
    }));

  const RECEIVED = { phone: NUMBER, about: 'sudah kami terima' };
  const READY = { phone: NUMBER, about: 'sudah siap diambil' };
  const PAID = { phone: NUMBER, about: 'pembayaran' };

  const setBehavior = (
    { shop }: Shop,
    behavior: Parameters<typeof fakeGowa.setBehavior>[1],
  ) => fakeGowa.setBehavior(shop.shop.id, behavior);

  /** As if the pause between two attempts were over. */
  const waitForRetry = ({ shop }: Shop) =>
    context.prisma.ticketMessage.updateMany({
      where: { shopId: shop.shop.id },
      data: { nextAttemptAt: new Date() },
    });

  /** As if this message had waited for too long. */
  const outwait = ({ shop }: Shop) =>
    context.prisma.ticketMessage.updateMany({
      where: { shopId: shop.shop.id },
      data: { nextAttemptAt: new Date(), sendBefore: new Date() },
    });

  async function post(
    { staff }: Shop,
    { id }: TicketBody,
    path: string,
    body: object,
  ): Promise<TicketBody> {
    const response = await staff.browser.post(`/tickets/${id}/${path}`).send({
      actionId: randomUUID(),
      membershipId: staff.membership.id,
      ...body,
    });

    expect(response.status).toBe(200);

    return (response.body as { data: TicketBody }).data;
  }

  const hold = (opened: Shop, ticket: TicketBody) =>
    post(opened, ticket, 'holds', { kind: 'dispute', reason: 'A stain' });

  const settle = (opened: Shop, ticket: TicketBody) =>
    post(opened, ticket, `holds/${ticket.holds[0]?.actionId}/resolution`, {
      note: 'Washed again',
    });

  const cancel = (opened: Shop, ticket: TicketBody) =>
    post(opened, ticket, 'cancellation', {
      expectedRevision: ticket.revision,
      reason: 'Changed their mind',
    });

  const correctPhone = (
    opened: Shop,
    ticket: TicketBody,
    customerPhone: string,
  ) =>
    post(opened, ticket, 'correction', {
      expectedRevision: ticket.revision,
      reason: 'A wrong digit',
      customerName: ticket.customerName,
      customerPhone,
      promisedAt: ticket.promisedAt,
      lines: ticket.lines.map(({ id, quantity }) => ({ lineId: id, quantity })),
    });

  /** As if the ticket had come back from a backup. */
  async function loseRecords({ shop }: Shop, { id }: TicketBody) {
    const { providerId, id: shopId } = shop.shop;

    const recovery = await context.prisma.recovery.create({
      data: {
        providerId,
        shopId,
        recordsUntil: new Date(Date.now() - 1000),
        startedAt: new Date(),
      },
    });

    await context.prisma.ticket.update({
      where: { id },
      data: { recoveryId: recovery.id },
    });
  }

  /** The tickets that wait for collection, and whether to call about them. */
  async function listReady({ staff }: Shop) {
    const response = await staff.browser
      .get('/tickets')
      .query({
        membershipId: staff.membership.id,
        list: 'awaiting-collection',
      })
      .expect(200);

    const { data } = response.body as {
      data: { reference: string; needsCall: boolean }[];
    };

    return data.map(({ reference, needsCall }) => ({ reference, needsCall }));
  }

  it('confirms an order to a customer who agreed', async () => {
    const opened = await openShop();
    const ticket = await takeIn(opened);

    expect(ticket).toMatchObject({
      whatsappUpdates: true,
      messages: [{ kind: 'received', phone: NUMBER, state: 'waiting' }],
    });

    await sendAll();

    expect(sentBy(opened)).toEqual([
      {
        phone: NUMBER,
        key: `${ticket.id}:received:${NUMBER}`,
        message: `Halo Ibu Sari,
cucian Anda sudah kami terima di ${opened.shop.shop.name}.

Nomor tiket: *${ticket.reference}*
Total: Rp25.000 (belum lunas)
Perkiraan selesai: Senin, 28 Desember 2099 pukul 14.00

Kami akan mengirim pesan lagi saat cucian Anda siap diambil.`,
      },
    ]);

    await expect(reload(opened.staff, ticket)).resolves.toMatchObject({
      messages: [
        {
          kind: 'received',
          state: 'sent',
          sentAt: expect.any(String) as string,
        },
      ],
    });
  });

  it.each([
    ['who did not agree', true, { whatsappUpdates: false }],
    ['of whom nobody asked', true, { whatsappUpdates: undefined }],
    ['of a shop that sends none', false, {}],
  ])('sends nothing to a customer %s', async (_, isOn, more) => {
    const opened = await openShop({ isOn });
    const ticket = await takeIn(opened, more);

    expect((await finish(opened, ticket)).messages).toEqual([]);
    await sendAll();
    expect(attemptsBy(opened)).toBe(0);
  });

  it('says when everything is ready, and whether it is paid', async () => {
    const opened = await openShop();

    const ticket = await takeIn(opened, {
      lines: exampleOrder(opened.shop).lines.slice(0, 2),
    });

    await sendAll();

    const half = await finish(opened, ticket);

    expect(half.messages).toHaveLength(1);
    await sendAll();
    expect(sentBy(opened)).toHaveLength(1);

    const paid = await pay(opened.staff, half);
    const started = await work(opened.staff, paid, 'Cuci Setrika', 'start');

    const ready = await work(opened.staff, started, 'Cuci Setrika', 'finish');

    expect(ready.messages).toMatchObject([
      { kind: 'received', state: 'sent' },
      { kind: 'paid', state: 'waiting' },
      { kind: 'ready', state: 'waiting' },
    ]);

    await sendAll();
    expect(textsBy(opened)).toEqual([RECEIVED, PAID, READY]);

    expect(sentBy(opened)[2]).toMatchObject({
      phone: NUMBER,
      message: expect.stringContaining('Total: Rp46.000 (lunas)') as string,
    });

    await expect(listReady(opened)).resolves.toEqual([
      { reference: ticket.reference, needsCall: false },
    ]);
  });

  it('sends once when the reply gets lost', async () => {
    const opened = await openShop();

    setBehavior(opened, 'lost reply');

    const ticket = await takeIn(opened);

    await sendAll();
    // Nothing more until the pause is over.
    await sendAll();
    expect(attemptsBy(opened)).toBe(1);

    await expect(reload(opened.staff, ticket)).resolves.toMatchObject({
      messages: [{ state: 'waiting' }],
    });

    setBehavior(opened, null);
    await waitForRetry(opened);
    await sendAll();
    expect(attemptsBy(opened)).toBe(2);
    expect(textsBy(opened)).toEqual([RECEIVED]);

    await expect(reload(opened.staff, ticket)).resolves.toMatchObject({
      messages: [{ state: 'sent' }],
    });
  });

  it('takes in orders while WhatsApp is off, and sends afterwards', async () => {
    const opened = await openShop();

    setBehavior(opened, 'off');
    await takeIn(opened);
    await sendAll();
    setBehavior(opened, { status: 409, code: 'DEVICE_NOT_READY' });
    await waitForRetry(opened);
    await sendAll();
    expect(sentBy(opened)).toEqual([]);

    setBehavior(opened, null);
    await waitForRetry(opened);
    await sendAll();
    expect(textsBy(opened)).toEqual([RECEIVED]);
  });

  it('028 A12: sends what waited once, in the language of now', async () => {
    const opened = await openShop();

    setBehavior(opened, 'off');

    const ticket = await takeIn(opened);

    await sendAll();

    await opened.staff.browser
      .put('/shop-language')
      .send({ membershipId: opened.staff.membership.id, language: 'en' })
      .expect(204);

    setBehavior(opened, null);
    await waitForRetry(opened);
    await sendAll();

    expect(sentBy(opened)).toEqual([
      expect.objectContaining({
        phone: NUMBER,
        message: expect.stringContaining(
          `Ticket number: *${ticket.reference}*`,
        ) as string,
      }),
    ]);
  });

  it('gives up on old news, and tells staff to call', async () => {
    const opened = await openShop();

    setBehavior(opened, 'off');

    const ticket = await finish(opened, await takeIn(opened));

    await sendAll();
    await outwait(opened);
    setBehavior(opened, null);

    const attempts = attemptsBy(opened);

    await sendAll();
    expect(attemptsBy(opened)).toBe(attempts);

    await expect(reload(opened.staff, ticket)).resolves.toMatchObject({
      messages: [{ kind: 'ready', state: 'failed', reason: 'too_late' }],
    });

    await expect(listReady(opened)).resolves.toEqual([
      { reference: ticket.reference, needsCall: true },
    ]);
  });

  it.each([
    ['INVALID_JID', 'not_on_whatsapp'],
    ['VALIDATION_ERROR', 'refused'],
  ])('tries only once after %s', async (code, reason) => {
    const opened = await openShop();

    setBehavior(opened, { status: 400, code });

    const ticket = await takeIn(opened);

    await sendAll();
    await waitForRetry(opened);
    await sendAll();
    expect(attemptsBy(opened)).toBe(1);

    await expect(reload(opened.staff, ticket)).resolves.toMatchObject({
      messages: [{ kind: 'received', state: 'failed', reason }],
    });
  });

  it('waits for as long as WhatsApp asks', async () => {
    const opened = await openShop();

    setBehavior(opened, {
      status: 429,
      code: 'SEND_PACING_LIMITED',
      results: { retry_after: 120 },
    });

    const { id } = await takeIn(opened);
    const start = Date.now();

    await sendAll();

    const { nextAttemptAt } =
      await context.prisma.ticketMessage.findFirstOrThrow({
        where: { ticketId: id },
      });

    expect(nextAttemptAt.getTime() - start).toBeGreaterThanOrEqual(120_000);
    expect(nextAttemptAt.getTime() - start).toBeLessThan(140_000);
  });

  it.each([
    [
      'collected',
      // That it was paid is still true.
      [{ kind: 'paid', text: PAID }],
      async (opened: Shop, ticket: TicketBody) => {
        await collect(opened.staff, await pay(opened.staff, ticket)).expect(
          200,
        );
      },
    ],
    // That it was taken in is true again.
    ['reopened', [{ kind: 'received', text: RECEIVED }], reopen],
    ['held', [], hold],
    [
      'cancelled',
      [],
      async (opened: Shop, ticket: TicketBody) =>
        cancel(opened, await reopen(opened, ticket)),
    ],
    ['back from a backup', [], loseRecords],
  ])("doesn't call a ticket ready that is %s", async (_, stillTrue, change) => {
    const opened = await openShop();
    const ticket = await finish(opened, await takeIn(opened));

    await change(opened, ticket);
    await waitForRetry(opened);

    await expect(reload(opened.staff, ticket)).resolves.toMatchObject({
      messages: stillTrue.map(({ kind }) => ({ kind })),
    });

    await sendAll();
    expect(textsBy(opened)).toEqual(stillTrue.map(({ text }) => text));
  });

  it('020 A9: sends one message about an order that is paid at once', async () => {
    const opened = await openShop();

    const ticket = await takeIn(opened, {
      payment: { amountIdr: 25_000, method: 'cash' },
    });

    expect(ticket.messages).toMatchObject([
      { kind: 'received', state: 'waiting' },
    ]);

    await sendAll();
    expect(textsBy(opened)).toEqual([RECEIVED]);

    expect(sentBy(opened)[0]?.message).toContain(
      `Nomor tiket: *${ticket.reference}*\nTotal: Rp25.000 (lunas)\n`,
    );
  });

  it('confirms a payment once, however often it is sent', async () => {
    const opened = await openShop();
    const { staff } = opened;
    const ticket = await takeIn(opened);

    await sendAll();

    const payment = {
      actionId: randomUUID(),
      amountIdr: ticket.totalIdr,
      method: 'cash',
    };

    await Promise.all([
      post(opened, ticket, 'payment', payment),
      post(opened, ticket, 'payment', payment),
    ]);

    await sendAll();

    expect(sentBy(opened)[1]).toEqual({
      phone: NUMBER,
      key: `${ticket.id}:paid:${NUMBER}`,
      message: `Halo Ibu Sari,
pembayaran Anda sudah kami terima di ${opened.shop.shop.name}.

Nomor tiket: *${ticket.reference}*
Total: Rp25.000 (lunas)

Terima kasih!`,
    });

    // A late repeat isn't news.
    await post(opened, ticket, 'payment', payment);
    await waitForRetry(opened);
    await sendAll();
    expect(attemptsBy(opened)).toBe(2);

    await expect(reload(staff, ticket)).resolves.toMatchObject({
      messages: [
        { kind: 'received', state: 'sent' },
        { kind: 'paid', state: 'sent' },
      ],
    });
  });

  it('confirms the payment of an order on hold, but not to call about it', async () => {
    const opened = await openShop();

    setBehavior(opened, { status: 400, code: 'INVALID_JID' });

    const ready = await finish(opened, await takeIn(opened));

    await pay(opened.staff, await hold(opened, ready));
    await sendAll();

    await expect(reload(opened.staff, ready)).resolves.toMatchObject({
      messages: [{ kind: 'paid', state: 'failed', reason: 'not_on_whatsapp' }],
    });

    await expect(listReady(opened)).resolves.toMatchObject([
      { needsCall: false },
    ]);
  });

  it("doesn't confirm a payment that a check after a recovery finds", async () => {
    const opened = await openShop();
    const ticket = await takeIn(opened);

    await sendAll();
    await loseRecords(opened, ticket);

    const checked = await post(opened, ticket, 'check', { result: 'paid' });

    expect(checked.payment).not.toBeNull();
    await sendAll();
    expect(textsBy(opened)).toEqual([RECEIVED]);
  });

  it('says that it is ready once the last hold is settled', async () => {
    const opened = await openShop();
    const held = await hold(opened, await takeIn(opened));

    await sendAll();

    const ready = await finish(opened, held);

    expect(ready.messages).toMatchObject([{ kind: 'received' }]);
    await sendAll();
    expect(textsBy(opened)).toEqual([RECEIVED]);

    await settle(opened, ready);
    await sendAll();
    expect(textsBy(opened)).toEqual([RECEIVED, READY]);
  });

  it('says it once, even if a service is done again', async () => {
    const opened = await openShop();
    const ready = await finish(opened, await takeIn(opened));

    await sendAll();
    expect(textsBy(opened)).toEqual([READY]);

    const reopened = await reopen(opened, ready);

    expect(reopened.messages).toMatchObject([
      { kind: 'received', state: 'waiting' },
      { kind: 'ready', state: 'sent' },
    ]);

    await work(opened.staff, reopened, 'Bed Cover', 'finish');
    await waitForRetry(opened);
    await sendAll();
    expect(attemptsBy(opened)).toBe(1);
  });

  it('tells a corrected number, once', async () => {
    const opened = await openShop();
    const ticket = await takeIn(opened, { customerPhone: '0812 9999 9999' });

    await sendAll();

    const corrected = await correctPhone(opened, ticket, '0812 3456 7890');

    expect(corrected.messages).toMatchObject([
      { phone: '6281299999999', state: 'sent' },
      { phone: NUMBER, state: 'waiting' },
    ]);

    await sendAll();
    // Only how it is written.
    await correctPhone(opened, corrected, '+62 812 3456 7890');
    await sendAll();

    expect(textsBy(opened)).toEqual([
      { ...RECEIVED, phone: '6281299999999' },
      RECEIVED,
    ]);
  });

  it('gives a message to one of two servers', async () => {
    const opened = await openShop();
    const sender = context.app.get(SendMessagesService);

    await sendAll();
    await takeIn(opened);
    await Promise.all([1, 2, 3, 4].map(() => sender.sendNext()));
    expect(attemptsBy(opened)).toBe(1);
  });

  it('sends one message for a request that arrives twice', async () => {
    const opened = await openShop();
    const order = orderFor(opened);

    await Promise.all([save(opened.staff, order), save(opened.staff, order)]);
    await sendAll();
    // A late repeat doesn't start it over either.
    await save(opened.staff, order);
    await waitForRetry(opened);
    await sendAll();
    expect(attemptsBy(opened)).toBe(1);
  });

  it.each([undefined, '021 555 1234'])(
    'refuses a promise of messages to %s',
    async (customerPhone) => {
      const opened = await openShop();
      const { staff, shop } = opened;

      await staff.browser
        .post('/tickets')
        .send({
          membershipId: staff.membership.id,
          ...orderFor(opened, { customerPhone }),
        })
        .expect(400);

      await expect(
        context.prisma.ticket.count({ where: { shopId: shop.shop.id } }),
      ).resolves.toBe(0);
    },
  );

  it('sends nothing more once the shop turns messages off', async () => {
    const opened = await openShop();

    await takeIn(opened);

    await context.prisma.shop.update({
      where: { id: opened.shop.shop.id },
      data: { whatsappSince: null },
    });

    await sendAll();
    expect(attemptsBy(opened)).toBe(0);
  });
});
