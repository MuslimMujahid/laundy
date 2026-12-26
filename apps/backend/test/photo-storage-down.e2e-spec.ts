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
});
