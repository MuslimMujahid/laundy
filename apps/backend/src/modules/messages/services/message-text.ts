import type { DueMessage, ShopAccess } from '../../../database/entities';

/** A name can hold line breaks, but the text has its own lines. */
const onOneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

const formatRupiah = (amountIdr: number) =>
  `Rp${new Intl.NumberFormat('id-ID').format(amountIdr)}`;

/** Such as "Senin, 28 Desember 2026 pukul 14.00". */
const formatTime = (time: Date, timeZone: string) =>
  new Intl.DateTimeFormat('id-ID', {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(time);

type MessageDetails = Pick<DueMessage, 'kind' | 'shopName'> & {
  ticket: Pick<
    DueMessage['ticket'],
    | 'customerName'
    | 'payment'
    | 'promisedAt'
    | 'reference'
    | 'timeZone'
    | 'totalIdr'
  >;
};

/**
 * What a customer reads, in their language. Someone else may see their phone,
 * so it doesn't say what is in the bag.
 */
export function messageText({
  kind,
  shopName,
  ticket,
}: MessageDetails): string {
  const shop = onOneLine(shopName);
  const greeting = `Halo ${onOneLine(ticket.customerName)},`;
  const reference = `Nomor tiket: *${ticket.reference}*`;
  const total = `Total: ${formatRupiah(ticket.totalIdr)}`;
  const isPaid = ticket.payment !== null;

  const paragraphs: Record<MessageDetails['kind'], string[]> = {
    received: [
      `${greeting}\ncucian Anda sudah kami terima di ${shop}.`,
      [
        reference,
        total,
        `Perkiraan selesai: ${formatTime(ticket.promisedAt, ticket.timeZone)}`,
      ].join('\n'),
      'Kami akan mengirim pesan lagi saat cucian Anda siap diambil.',
    ],
    ready: [
      `${greeting}\ncucian Anda sudah siap diambil di ${shop}.`,
      [
        reference,
        `${total} (${isPaid ? 'sudah dibayar' : 'belum dibayar'})`,
      ].join('\n'),
      'Mohon sebutkan nomor tiket saat mengambil. Terima kasih!',
    ],
    paid: [
      `${greeting}\npembayaran Anda sudah kami terima di ${shop}.`,
      [reference, `${total} (lunas)`].join('\n'),
      'Terima kasih!',
    ],
  };

  return paragraphs[kind].join('\n\n');
}

/** Every text for an order that doesn't exist. */
export function exampleTexts({
  shopName,
  timeZone,
}: Pick<ShopAccess, 'shopName' | 'timeZone'>) {
  const text = (kind: MessageDetails['kind']) =>
    messageText({
      kind,
      shopName,
      ticket: {
        reference: 'W-0123',
        customerName: 'Ibu Sari',
        promisedAt: new Date('2027-01-04T07:00:00.000Z'),
        timeZone,
        totalIdr: 54_000,
        payment: null,
      },
    });

  return {
    received: text('received'),
    ready: text('ready'),
    paid: text('paid'),
  };
}
