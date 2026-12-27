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
      messageText({ kind: 'received', shopName: 'Laundry Melati', ticket }),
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

describe('exampleTexts', () => {
  it('uses the name and the time zone of the shop', () => {
    const { received, ready, paid } = exampleTexts({
      shopName: 'Laundry Melati',
      timeZone: 'Asia/Jayapura',
    });

    expect(received).toContain('sudah kami terima di Laundry Melati.');
    expect(received).toContain('Senin, 4 Januari 2027 pukul 16.00');
    expect(ready).toContain('sudah siap diambil di Laundry Melati.');
    expect(paid).toContain('sudah kami terima di Laundry Melati.');
  });
});
