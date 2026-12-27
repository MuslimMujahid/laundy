import { fakeGowa, QR_CODE } from './fake-gowa';
import type { TrialShop } from '../scripts/trial-shop';
import type { Test } from 'supertest';
import { useShopApp, type Staff } from './shop-fixtures';

const PHONE = '6281200000000';

describe('Connecting WhatsApp (e2e)', () => {
  const context = useShopApp();
  const { createShop, signInStaff } = context;

  afterEach(() => fakeGowa.setOff(false));
  afterAll(() => fakeGowa.close());

  type Step = 'qr' | 'on' | 'off';

  const change = ({ browser, membership }: Staff, step: Step) =>
    browser.post(`/whatsapp/${step}`).send({ membershipId: membership.id });

  /** The page also shows examples, which one test checks. */
  const expectStatus = (request: Test, status: object) =>
    request.expect(200).expect(({ body }) => {
      const { examples, ...rest } = (body as { data: { examples: object } })
        .data;

      expect(rest).toEqual(status);

      expect(Object.keys(examples)).toEqual([
        'received',
        'ready',
        'paid',
        'readyForDelivery',
        'onTheWay',
      ]);
    });

  const look = ({ browser }: Staff) => browser.get('/whatsapp');

  /** What scanning the code does. */
  const scan = ({ shop }: TrialShop) =>
    fakeGowa.devices.set(shop.id, { phone: PHONE });

  async function openShop() {
    const shop = await createShop();

    return { shop, owner: await signInStaff(shop, ['owner']) };
  }

  const sends = async (staff: Staff) => {
    const response = await staff.browser.get('/shop-session').expect(200);

    return (response.body as { data: { shop: { sendsWhatsapp: boolean } } })
      .data.shop.sendsWhatsapp;
  };

  it('takes an owner from a code to messages and back', async () => {
    const { shop, owner } = await openShop();

    await expectStatus(look(owner), {
      isOn: false,
      link: { state: 'unlinked' },
    });

    await change(owner, 'on')
      .expect(409)
      .expect(({ body }) =>
        expect(body).toMatchObject({ error: { code: 'WHATSAPP_NOT_LINKED' } }),
      );

    const code = {
      data: { qr: { png: QR_CODE.toString('base64'), expiresInSeconds: 30 } },
    };

    await change(owner, 'qr').expect(200, code);
    // The first one ran out before anybody scanned it.
    await change(owner, 'qr').expect(200, code);
    scan(shop);
    await change(owner, 'qr').expect(200, { data: { qr: null } });

    const link = { state: 'linked', phone: PHONE };

    await expectStatus(look(owner), { isOn: false, link });
    await expect(sends(owner)).resolves.toBe(false);

    await expectStatus(change(owner, 'on'), { isOn: true, link });
    await expectStatus(look(owner), { isOn: true, link });
    await expect(sends(owner)).resolves.toBe(true);

    await expectStatus(change(owner, 'off'), {
      isOn: false,
      link: { state: 'unlinked' },
    });

    expect(fakeGowa.devices.has(shop.shop.id)).toBe(false);
    await expect(sends(owner)).resolves.toBe(false);
  });

  it("keeps each shop's number to itself", async () => {
    const first = await openShop();
    const second = await openShop();

    await change(first.owner, 'qr').expect(200);
    scan(first.shop);

    await expectStatus(look(second.owner), {
      isOn: false,
      link: { state: 'unlinked' },
    });

    await change(second.owner, 'off').expect(200);
    expect(fakeGowa.devices.has(first.shop.shop.id)).toBe(true);
  });

  it('is only for an owner', async () => {
    const { shop } = await openShop();
    const staff = await signInStaff(shop, ['counter', 'processing']);
    const elsewhere = await signInStaff(shop, ['owner'], 'remote');

    const passwordOnly = await signInStaff(
      shop,
      ['owner'],
      'password only elsewhere',
    );

    for (const refused of [staff, passwordOnly]) {
      await look(refused).expect(403);
      await change(refused, 'qr').expect(403);
      await change(refused, 'on').expect(403);
      await change(refused, 'off').expect(403);
    }

    await context.openBrowser().get('/whatsapp').expect(401);
    await look(elsewhere).expect(200);
    expect(fakeGowa.devices.has(shop.shop.id)).toBe(false);
  });

  it('refuses the page of someone who has signed out', async () => {
    const { shop, owner } = await openShop();
    const colleague = await signInStaff(shop, ['owner']);

    await change({ ...owner, membership: colleague.membership }, 'off')
      .expect(409)
      .expect(({ body }) =>
        expect(body).toMatchObject({ error: { code: 'SESSION_CHANGED' } }),
      );
  });

  it('says that WhatsApp is out of reach, and still turns messages off', async () => {
    const { shop, owner } = await openShop();

    scan(shop);
    await change(owner, 'on').expect(200);
    fakeGowa.setOff(true);

    await expectStatus(look(owner), {
      isOn: true,
      link: { state: 'unavailable' },
    });

    for (const step of ['qr', 'off'] as const) {
      await change(owner, step)
        .expect(503)
        .expect(({ body }) =>
          expect(body).toMatchObject({
            error: { code: 'WHATSAPP_UNAVAILABLE' },
          }),
        );
    }

    await expect(sends(owner)).resolves.toBe(false);

    // The number is still connected, so the owner can try again.
    fakeGowa.setOff(false);

    await expectStatus(look(owner), {
      isOn: false,
      link: { state: 'linked', phone: PHONE },
    });
  });
});
