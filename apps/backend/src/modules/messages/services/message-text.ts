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
    | 'deliverAt'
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
  const status = ticket.payment ? 'lunas' : 'belum lunas';
  const total = `Total: ${formatRupiah(ticket.totalIdr)} (${status})`;

  const { deliverAt } = ticket;

  const plannedAt = deliverAt
    ? [`Rencana antar: ${formatTime(deliverAt, ticket.timeZone)}`]
    : [];

  const paragraphs: Record<MessageDetails['kind'], string[]> = {
    received: [
      `${greeting}\ncucian Anda sudah kami terima di ${shop}.`,
      [
        reference,
        total,
        `Perkiraan selesai: ${formatTime(ticket.promisedAt, ticket.timeZone)}`,
        ...plannedAt,
      ].join('\n'),
      `Kami akan mengirim pesan lagi saat cucian Anda siap ${deliverAt ? 'diantar' : 'diambil'}.`,
    ],
    ready: deliverAt
      ? [
          `${greeting}\ncucian Anda di ${shop} sudah siap dan akan kami antar.`,
          [reference, total, ...plannedAt].join('\n'),
          ticket.payment
            ? 'Terima kasih!'
            : 'Mohon lunasi pembayaran sebelum cucian kami antar. Terima kasih!',
        ]
      : [
          `${greeting}\ncucian Anda sudah siap diambil di ${shop}.`,
          [reference, total].join('\n'),
          'Mohon sebutkan nomor tiket saat mengambil. Terima kasih!',
        ],
    on_the_way: [
      `${greeting}\ncucian Anda dari ${shop} sedang kami antar.`,
      [reference, total].join('\n'),
      'Mohon pastikan ada yang menerima. Terima kasih!',
    ],
    paid: [
      `${greeting}\npembayaran Anda sudah kami terima di ${shop}.`,
      [reference, total].join('\n'),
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
  const text = (kind: MessageDetails['kind'], deliverAt: Date | null = null) =>
    messageText({
      kind,
      shopName,
      ticket: {
        reference: 'W-0123',
        customerName: 'Ibu Sari',
        promisedAt: new Date('2027-01-04T07:00:00.000Z'),
        timeZone,
        deliverAt,
        totalIdr: 54_000,
        payment:
          kind === 'paid' || kind === 'on_the_way' ? { actionId: '' } : null,
      },
    });

  const deliverAt = new Date('2027-01-04T09:00:00.000Z');

  return {
    received: text('received'),
    ready: text('ready'),
    paid: text('paid'),
    readyForDelivery: text('ready', deliverAt),
    onTheWay: text('on_the_way', deliverAt),
  };
}
