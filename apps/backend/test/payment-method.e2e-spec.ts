import { randomUUID } from 'node:crypto';
import type { StaffRole } from '../src/generated/prisma/client';
import { hashPhoto, MAX_PHOTO_BYTES } from '../src/shared/photos';
import { newPhoto, openBucket } from './photo-steps';
import {
  exampleOrder,
  useShopApp,
  type SignInPlace,
  type Staff,
  type TicketBody,
} from './shop-fixtures';
import { ticketSteps } from './ticket-steps';

describe('Payment method and photo (e2e)', () => {
  const context = useShopApp();
  const { signInStaff, createShop, save } = context;
  const { reload } = ticketSteps(context);
  const bucket = openBucket();

  afterAll(() => bucket.close());

  async function setUp() {
    const shop = await createShop();
    const staff = await signInStaff(shop);
    const ticket = await save(staff, exampleOrder(shop));

    return { shop, staff, ticket, shopId: shop.shop.id };
  }

  const send = (
    { browser, membership }: Staff,
    { id, totalIdr }: TicketBody,
    content: object,
  ) =>
    browser.post(`/tickets/${id}/payment`).send({
      actionId: randomUUID(),
      membershipId: membership.id,
      amountIdr: totalIdr,
      ...content,
    });

  async function pay(...payment: Parameters<typeof send>) {
    const response = await send(...payment).expect(200);

    return (response.body as { data: TicketBody }).data;
  }

  const askPhoto = (
    { browser, membership }: Staff,
    actionId: string | undefined,
    membershipId = membership.id,
  ) => browser.get(`/payments/${actionId}/photo`).query({ membershipId });

  async function openPhoto(staff: Staff, actionId: string | undefined) {
    const response = await askPhoto(staff, actionId).expect(200);

    return Buffer.from(
      (response.body as { data: { jpeg: string } }).data.jpeg,
      'base64',
    );
  }

  const countPayments = ({ id: ticketId }: TicketBody) =>
    context.prisma.payment.count({ where: { ticketId } });

  it('A1: records cash without a photo', async () => {
    const { staff, ticket, shopId } = await setUp();
    const { payment } = await pay(staff, ticket, { method: 'cash' });

    expect(payment).toMatchObject({
      method: 'cash',
      hasPhoto: false,
      missingPhotoReason: null,
    });

    await askPhoto(staff, payment?.actionId).expect(404);
    await expect(bucket.list(shopId)).resolves.toEqual([]);
  });

  it.each(['qris', 'transfer'])(
    'A2: keeps the photo of a %s payment',
    async (method) => {
      const { staff, ticket, shopId } = await setUp();
      // The largest one, so this also shows that the request isn't too long.
      const photo = newPhoto(MAX_PHOTO_BYTES);

      const { payment } = await pay(staff, ticket, {
        method,
        photo: photo.toString('base64'),
      });

      expect(payment).toMatchObject({
        method,
        hasPhoto: true,
        missingPhotoReason: null,
      });

      await expect(openPhoto(staff, payment?.actionId)).resolves.toEqual(photo);

      const { photoKey, photoHash } =
        await context.prisma.payment.findFirstOrThrow({
          where: { ticketId: ticket.id },
        });

      expect(photoHash).toBe(hashPhoto(photo));
      await expect(bucket.list(shopId)).resolves.toEqual([photoKey]);

      // Where it is stored stays inside the backend.
      expect(JSON.stringify(await reload(staff, ticket))).not.toContain(
        photoKey,
      );
    },
  );

  it('A3: keeps the reason why there is no photo', async () => {
    const { staff, ticket, shopId } = await setUp();

    const { payment } = await pay(staff, ticket, {
      method: 'transfer',
      missingPhotoReason: '  Camera is broken ',
    });

    expect(payment).toMatchObject({
      method: 'transfer',
      hasPhoto: false,
      missingPhotoReason: 'Camera is broken',
    });

    await expect(bucket.list(shopId)).resolves.toEqual([]);
  });

  describe('A4: refuses', () => {
    let staff: Staff;
    let ticket: TicketBody;
    let shopId: string;

    beforeAll(async () => {
      ({ staff, ticket, shopId } = await setUp());
    });

    const photo = newPhoto().toString('base64');
    const missingPhotoReason = 'Camera is broken';
    const png = Buffer.from('89504e470d0a1a0a00', 'hex').toString('base64');

    it.each<[string, object]>([
      ['no method', {}],
      ['another method', { method: 'card' }],
      ['cash with a photo', { method: 'cash', photo }],
      ['cash with a reason', { method: 'cash', missingPhotoReason }],
      ['QRIS with nothing', { method: 'qris' }],
      ['QRIS with both', { method: 'qris', photo, missingPhotoReason }],
      ['a blank reason', { method: 'qris', missingPhotoReason: '  ' }],
      [
        'a long reason',
        { method: 'qris', missingPhotoReason: 'x'.repeat(201) },
      ],
      ['an empty photo', { method: 'qris', photo: '' }],
      ['a PNG', { method: 'qris', photo: png }],
      ['half a photo', { method: 'qris', photo: photo.slice(0, 1000) }],
      ['damaged Base64', { method: 'qris', photo: `${photo}!` }],
      ['a photo that is no text', { method: 'qris', photo: [1, 2] }],
      [
        'a photo that is too large',
        {
          method: 'qris',
          photo: newPhoto(MAX_PHOTO_BYTES + 1).toString('base64'),
        },
      ],
    ])('%s', async (_, content) => {
      const response = await send(staff, ticket, content).expect(400);

      expect(response.body).toMatchObject({ error: { code: 'BAD_REQUEST' } });
      await expect(countPayments(ticket)).resolves.toBe(0);
      await expect(bucket.list(shopId)).resolves.toEqual([]);
    });

    it('a request that is far too long', async () => {
      const response = await send(staff, ticket, {
        method: 'qris',
        photo: newPhoto(600_000).toString('base64'),
      });

      expect(response.status).toBe(413);
      await expect(countPayments(ticket)).resolves.toBe(0);
    });
  });

  it('A5: answers a repeat with the same payment, and refuses a changed one', async () => {
    const { staff, ticket, shopId } = await setUp();
    const photo = newPhoto();

    const request = {
      actionId: randomUUID(),
      method: 'qris',
      photo: photo.toString('base64'),
    };

    const [paid, ...repeats] = await Promise.all(
      [1, 2, 3].map(() => pay(staff, ticket, request)),
    );

    expect(repeats).toEqual([paid, paid]);

    for (const changed of [
      { ...request, method: 'transfer' },
      { ...request, photo: newPhoto().toString('base64') },
      {
        ...request,
        photo: undefined,
        missingPhotoReason: 'Camera is broken',
      },
      { ...request, photo: undefined, method: 'cash' },
    ]) {
      const response = await send(staff, ticket, changed).expect(409);

      expect(response.body).toMatchObject({
        error: { code: 'ACTION_CONTENT_MISMATCH' },
      });
    }

    await expect(countPayments(ticket)).resolves.toBe(1);
    await expect(bucket.list(shopId)).resolves.toHaveLength(1);
    await expect(openPhoto(staff, request.actionId)).resolves.toEqual(photo);
  });

  it('A6: keeps one photo when two people record the payment', async () => {
    const { shop, staff, ticket, shopId } = await setUp();
    const colleague = await signInStaff(shop);

    const attempts = [staff, colleague, staff, colleague].map((person) => ({
      person,
      photo: newPhoto(),
      actionId: randomUUID(),
    }));

    const responses = await Promise.all(
      attempts.map(({ person, photo, actionId }) =>
        send(person, ticket, {
          actionId,
          method: 'qris',
          photo: photo.toString('base64'),
        }),
      ),
    );

    expect(responses.map(({ status }) => status).sort()).toEqual([
      200, 409, 409, 409,
    ]);

    for (const { status, body } of responses) {
      if (status === 409) {
        expect(body).toMatchObject({ error: { code: 'ALREADY_PAID' } });
      }
    }

    const { payment } = await reload(staff, ticket);

    const winner = attempts.find(
      ({ actionId }) => actionId === payment?.actionId,
    );

    await expect(openPhoto(staff, payment?.actionId)).resolves.toEqual(
      winner?.photo,
    );

    await expect(bucket.list(shopId)).resolves.toHaveLength(1);
  });

  it('keeps no photo of a payment that is refused', async () => {
    const { shop, staff, ticket, shopId } = await setUp();
    const photo = newPhoto().toString('base64');

    await send(staff, ticket, { amountIdr: 1, method: 'qris', photo }).expect(
      400,
    );

    for (const [roles, place] of [
      [['processing'], 'shop'],
      [['owner', 'counter'], 'remote'],
    ] satisfies [StaffRole[], SignInPlace][]) {
      const other = await signInStaff(shop, roles, place);

      await send(other, ticket, { method: 'qris', photo }).expect(403);
    }

    await expect(countPayments(ticket)).resolves.toBe(0);
    await expect(bucket.list(shopId)).resolves.toEqual([]);
  });

  it('A7: shows the photo only to counter staff and the owner at the shop', async () => {
    const { shop, staff, ticket } = await setUp();

    const { payment } = await pay(staff, ticket, {
      method: 'qris',
      photo: newPhoto().toString('base64'),
    });

    const actionId = payment?.actionId;

    for (const [roles, place, status] of [
      [['counter'], 'shop', 200],
      [['owner'], 'shop', 200],
      [['processing'], 'shop', 403],
      [['owner', 'counter'], 'remote', 403],
      [['owner'], 'password only elsewhere', 403],
    ] satisfies [StaffRole[], SignInPlace, number][]) {
      const person = await signInStaff(shop, roles, place);

      expect([roles, place, (await askPhoto(person, actionId)).status]).toEqual(
        [roles, place, status],
      );
    }

    const neighbour = await signInStaff(
      await createShop(shop.shop.providerId),
      ['owner', 'counter'],
    );

    await askPhoto(neighbour, actionId).expect(404);

    const changed = await askPhoto(staff, actionId, randomUUID()).expect(409);

    expect(changed.body).toMatchObject({ error: { code: 'SESSION_CHANGED' } });

    await context.prisma.session.update({
      where: { id: staff.sessionId },
      data: { expiresAt: new Date('2020-01-01T00:00:00Z') },
    });

    await askPhoto(staff, actionId).expect(401);
  });

  it('A22: says so when a photo is missing or was replaced', async () => {
    const { staff, ticket } = await setUp();

    const { payment } = await pay(staff, ticket, {
      method: 'qris',
      photo: newPhoto().toString('base64'),
    });

    const { photoKey } = await context.prisma.payment.findFirstOrThrow({
      where: { ticketId: ticket.id },
    });

    await bucket.replace(photoKey ?? '', newPhoto());

    const replaced = await askPhoto(staff, payment?.actionId).expect(404);

    expect(replaced.body).toMatchObject({
      error: { message: 'This photo is missing or damaged' },
    });

    await bucket.remove(photoKey ?? '');
    await askPhoto(staff, payment?.actionId).expect(404);
    await expect(reload(staff, ticket)).resolves.toMatchObject({ payment });
  });

  it('refuses incomplete evidence in the database itself', async () => {
    const { staff, ticket } = await setUp();

    await pay(staff, ticket, { method: 'cash' });

    const photo = { photoKey: 'key', photoHash: 'a'.repeat(64) };

    for (const data of [
      { method: 'qris' as const },
      { method: 'transfer' as const, ...photo, missingPhotoReason: 'Both' },
      { method: 'cash' as const, ...photo },
      { method: null, ...photo },
      { method: 'qris' as const, photoKey: 'key' },
      { method: 'qris' as const, ...photo, photoHash: 'short' },
      { method: 'qris' as const, missingPhotoReason: ' ' },
    ]) {
      await expect(
        context.prisma.payment.updateMany({
          where: { ticketId: ticket.id },
          data,
        }),
      ).rejects.toThrow();
    }
  });
});
