import type { DueMessage } from '../../../database/entities';
import { exampleTexts, messageText } from './message-text';

const ticket: DueMessage['ticket'] = {
  id: 'ticket',
  reference: 'W-0017',
  customerName: ' Ibu\nSari ',
  customerPhone: '0812 3456 7890',
  whatsappUpdates: true,
  intakeAt: new Date('2026-12-25T07:00:00.000Z'),
  promisedAt: new Date('2026-12-28T07:00:00.000Z'),
  timeZone: 'Asia/Makassar',
  totalIdr: 54_000,
  readyAt: null,
  deliverAt: null,
  outAt: null,
  collectedAt: null,
  cancelledAt: null,
  openHoldCount: 0,
  recoveryId: null,
  lines: [{ label: 'Bed Cover', progress: 'received' }],
  payment: null,
  messages: [],
};

describe('messageText', () => {
  it('confirms the order in the time of the shop', () => {
    expect(
      messageText({
        kind: 'received',
        shopName: 'Laundry Melati',
        language: 'id',
        ticket,
      }),
    ).toBe(
      `Halo Ibu Sari,
cucian Anda sudah kami terima di Laundry Melati.

Nomor tiket: *W-0017*
Total: Rp54.000 (belum lunas)
Perkiraan selesai: Senin, 28 Desember 2026 pukul 15.00

Kami akan mengirim pesan lagi saat cucian Anda siap diambil.`,
    );
  });

  it.each([
    [null, 'belum lunas'],
    [{ actionId: 'payment' }, 'lunas'],
  ])('says that it is ready, and whether it is paid', (payment, paid) => {
    expect(
      messageText({
        kind: 'ready',
        shopName: 'Laundry Melati',
        language: 'id',
        ticket: { ...ticket, payment },
      }),
    ).toBe(
      `Halo Ibu Sari,
cucian Anda sudah siap diambil di Laundry Melati.

Nomor tiket: *W-0017*
Total: Rp54.000 (${paid})

Mohon sebutkan nomor tiket saat mengambil. Terima kasih!`,
    );
  });

  it('confirms a payment', () => {
    expect(
      messageText({
        kind: 'paid',
        shopName: 'Laundry Melati',
        language: 'id',
        ticket: { ...ticket, payment: { actionId: 'payment' } },
      }),
    ).toBe(
      `Halo Ibu Sari,
pembayaran Anda sudah kami terima di Laundry Melati.

Nomor tiket: *W-0017*
Total: Rp54.000 (lunas)

Terima kasih!`,
    );
  });
});

describe('messageText for a delivery', () => {
  const delivered = {
    ...ticket,
    deliverAt: new Date('2026-12-28T09:30:00.000Z'),
  };

  const text = (
    kind: DueMessage['kind'],
    payment: DueMessage['ticket']['payment'] = null,
  ) =>
    messageText({
      kind,
      shopName: 'Laundry Melati',
      language: 'id',
      ticket: { ...delivered, payment },
    });

  it('says when it will be brought, without the address', () => {
    expect(text('received')).toBe(
      `Halo Ibu Sari,
cucian Anda sudah kami terima di Laundry Melati.

Nomor tiket: *W-0017*
Total: Rp54.000 (belum lunas)
Perkiraan selesai: Senin, 28 Desember 2026 pukul 15.00
Rencana antar: Senin, 28 Desember 2026 pukul 17.30

Kami akan mengirim pesan lagi saat cucian Anda siap diantar.`,
    );
  });

  it('asks for the payment first, because nobody takes it at the door', () => {
    expect(text('ready')).toBe(
      `Halo Ibu Sari,
cucian Anda di Laundry Melati sudah siap dan akan kami antar.

Nomor tiket: *W-0017*
Total: Rp54.000 (belum lunas)
Rencana antar: Senin, 28 Desember 2026 pukul 17.30

Mohon lunasi pembayaran sebelum cucian kami antar. Terima kasih!`,
    );

    expect(text('ready', { actionId: 'payment' })).not.toContain('lunasi');
  });

  it('says that it is on its way', () => {
    expect(text('on_the_way', { actionId: 'payment' })).toBe(
      `Halo Ibu Sari,
cucian Anda dari Laundry Melati sedang kami antar.

Nomor tiket: *W-0017*
Total: Rp54.000 (lunas)

Mohon pastikan ada yang menerima. Terima kasih!`,
    );
  });
});

describe('messageText in English', () => {
  const planned = new Date('2026-12-28T09:30:00.000Z');

  const text = (
    kind: DueMessage['kind'],
    changes: Partial<DueMessage['ticket']> = {},
  ) =>
    messageText({
      kind,
      shopName: 'Laundry Melati',
      language: 'en',
      ticket: { ...ticket, ...changes },
    });

  const isPaid = { payment: { actionId: 'payment' } };

  it('confirms the order', () => {
    expect(text('received')).toBe(
      `Hello Ibu Sari,
We have received your laundry at Laundry Melati.

Ticket number: *W-0017*
Total: Rp54,000 (not paid yet)
Expected to be ready: Monday, 28 December 2026 at 15:00

We will send another message when your laundry is ready to collect.`,
    );
  });

  it('confirms an order that will be delivered', () => {
    expect(text('received', { deliverAt: planned })).toBe(
      `Hello Ibu Sari,
We have received your laundry at Laundry Melati.

Ticket number: *W-0017*
Total: Rp54,000 (not paid yet)
Expected to be ready: Monday, 28 December 2026 at 15:00
Planned delivery: Monday, 28 December 2026 at 17:30

We will send another message when your laundry is ready to be delivered.`,
    );
  });

  it('says that it is ready to collect', () => {
    expect(text('ready', isPaid)).toBe(
      `Hello Ibu Sari,
Your laundry is ready to collect at Laundry Melati.

Ticket number: *W-0017*
Total: Rp54,000 (paid)

Please mention the ticket number when you collect it. Thank you!`,
    );
  });

  it('asks for the payment before a delivery, unless it is paid', () => {
    expect(text('ready', { deliverAt: planned })).toBe(
      `Hello Ibu Sari,
Your laundry at Laundry Melati is ready, and we will bring it to you.

Ticket number: *W-0017*
Total: Rp54,000 (not paid yet)
Planned delivery: Monday, 28 December 2026 at 17:30

Please pay before we bring your laundry. Thank you!`,
    );

    expect(text('ready', { deliverAt: planned, ...isPaid })).not.toContain(
      'Please pay',
    );
  });

  it('says that it is on its way', () => {
    expect(text('on_the_way', isPaid)).toBe(
      `Hello Ibu Sari,
Your laundry from Laundry Melati is on its way to you.

Ticket number: *W-0017*
Total: Rp54,000 (paid)

Please make sure that someone can receive it. Thank you!`,
    );
  });

  it('confirms a payment', () => {
    expect(text('paid', isPaid)).toBe(
      `Hello Ibu Sari,
We have received your payment at Laundry Melati.

Ticket number: *W-0017*
Total: Rp54,000 (paid)

Thank you!`,
    );
  });
});

describe('exampleTexts', () => {
  it('uses the name and the time zone of the shop', () => {
    const { received, ready, paid } = exampleTexts({
      shopName: 'Laundry Melati',
      language: 'id',
      timeZone: 'Asia/Jayapura',
    });

    expect(received).toContain('sudah kami terima di Laundry Melati.');
    expect(received).toContain('Senin, 4 Januari 2027 pukul 16.00');
    expect(ready).toContain('sudah siap diambil di Laundry Melati.');
    expect(paid).toContain('sudah kami terima di Laundry Melati.');
  });

  it('uses the language of the shop', () => {
    const { received, paid } = exampleTexts({
      shopName: 'Laundry Melati',
      timeZone: 'Asia/Jayapura',
      language: 'en',
    });

    expect(received).toContain('Monday, 4 January 2027 at 16:00');
    expect(paid).toContain('We have received your payment at Laundry Melati.');
  });
});
