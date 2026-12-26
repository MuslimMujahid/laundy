import { randomUUID } from 'node:crypto';
import { exampleOrder, useShopApp } from './shop-fixtures';

/** The setup of the tests has no WhatsApp service, like many servers. */
describe('A server without WhatsApp (e2e)', () => {
  const context = useShopApp();
  const { createShop, signInStaff, save } = context;

  it('says so to the owner, and takes in orders as before', async () => {
    const shop = await createShop();
    const owner = await signInStaff(shop, ['owner', 'counter']);
    const body = { membershipId: owner.membership.id };

    const expectNotSetUp = ({ body }: { body: unknown }) =>
      expect(body).toMatchObject({
        data: { isOn: false, link: { state: 'not_set_up' } },
      });

    await owner.browser.get('/whatsapp').expect(200).expect(expectNotSetUp);

    await owner.browser.post('/whatsapp/qr').send(body).expect(503);
    await owner.browser.post('/whatsapp/on').send(body).expect(503);

    await owner.browser
      .post('/whatsapp/off')
      .send(body)
      .expect(200)
      .expect(expectNotSetUp);

    await expect(
      save(owner, {
        ...exampleOrder(shop),
        actionId: randomUUID(),
        customerPhone: '0812 3456 7890',
        whatsappUpdates: true,
      }),
    ).resolves.toMatchObject({ whatsappUpdates: true, messages: [] });
  });
});
