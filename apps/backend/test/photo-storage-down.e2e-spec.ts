import './no-storage';
import { randomUUID } from 'node:crypto';
import { newPhoto } from './photo-steps';
import { exampleOrder, useShopApp } from './shop-fixtures';

describe('Payments without the object storage (e2e)', () => {
  const context = useShopApp();

  it('A21: refuses a photo, and still takes cash', async () => {
    const shop = await context.createShop();
    const staff = await context.signInStaff(shop);
    const ticket = await context.save(staff, exampleOrder(shop));

    const pay = (content: object) =>
      staff.browser.post(`/tickets/${ticket.id}/payment`).send({
        actionId: randomUUID(),
        membershipId: staff.membership.id,
        amountIdr: ticket.totalIdr,
        ...content,
      });

    const refused = await pay({
      method: 'qris',
      photo: newPhoto().toString('base64'),
    }).expect(503);

    expect(refused.body).toMatchObject({
      error: { code: 'PHOTO_STORAGE_UNAVAILABLE' },
    });

    await expect(
      context.prisma.action.count({
        where: { ticketId: ticket.id, kind: 'ticket.pay' },
      }),
    ).resolves.toBe(0);

    await pay({ method: 'cash' }).expect(200);
  });

  it('020 A8: saves no ticket without the photo of its payment', async () => {
    const shop = await context.createShop();
    const staff = await context.signInStaff(shop);
    const order = exampleOrder(shop);

    const saveWith = (payment: object) =>
      staff.browser.post('/tickets').send({
        ...order,
        membershipId: staff.membership.id,
        payment: { amountIdr: 54_000, ...payment },
      });

    const refused = await saveWith({
      method: 'qris',
      photo: newPhoto().toString('base64'),
    }).expect(503);

    expect(refused.body).toMatchObject({
      error: { code: 'PHOTO_STORAGE_UNAVAILABLE' },
    });

    await expect(
      context.prisma.ticket.count({ where: { shopId: shop.shop.id } }),
    ).resolves.toBe(0);

    // The same attempt goes on without a photo.
    await saveWith({
      method: 'qris',
      missingPhotoReason: "The photo can't be stored",
    }).expect(201);
  });
});
