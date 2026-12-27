import type {
  DueMessage,
  Language,
  ShopAccess,
} from '../../../database/entities';

/** A name can hold line breaks, but the text has its own lines. */
const onOneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Such as "Rp54.000", or "Rp54,000" in English. */
const formatRupiah = (amountIdr: number, language: Language) =>
  `Rp${new Intl.NumberFormat(language === 'id' ? 'id-ID' : 'en-GB').format(amountIdr)}`;

/**
 * Such as "Senin, 28 Desember 2026 pukul 14.00", or "Monday, 28 December 2026
 * at 14:00".
 */
const formatTime = (time: Date, timeZone: string, language: Language) => {
  const parts = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(language === 'id' ? 'id-ID' : 'en-GB', {
      timeZone,
      ...options,
    });

  const day = parts({ day: 'numeric', month: 'long', year: 'numeric' });
  const clock = parts({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

  // Put together here, because the joining words differ between versions of ICU.
  return [
    `${parts({ weekday: 'long' }).format(time)}, ${day.format(time)}`,
    clock.format(time),
  ].join(language === 'id' ? ' pukul ' : ' at ');
};

type MessageDetails = Pick<DueMessage, 'kind' | 'shopName' | 'language'> & {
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

/** What the sentences are about, written for the language. */
type Facts = {
  shop: string;
  customer: string;
  reference: string;
  total: string;
  promisedAt: string;
  /** Null if the customer comes to collect it. */
  deliverAt: string | null;
  isPaid: boolean;
};

/** The paragraphs of a message. Each can have more than one line. */
type Paragraphs = Record<MessageDetails['kind'], string[]>;

function inIndonesian({ shop, customer, deliverAt, ...facts }: Facts) {
  const greeting = `Halo ${customer},`;
  const reference = `Nomor tiket: *${facts.reference}*`;
  const total = `Total: ${facts.total} (${facts.isPaid ? 'lunas' : 'belum lunas'})`;
  const planned = deliverAt ? [`Rencana antar: ${deliverAt}`] : [];

  return {
    received: [
      `${greeting}\ncucian Anda sudah kami terima di ${shop}.`,
      [
        reference,
        total,
        `Perkiraan selesai: ${facts.promisedAt}`,
        ...planned,
      ].join('\n'),
      `Kami akan mengirim pesan lagi saat cucian Anda siap ${deliverAt ? 'diantar' : 'diambil'}.`,
    ],
    ready: deliverAt
      ? [
          `${greeting}\ncucian Anda di ${shop} sudah siap dan akan kami antar.`,
          [reference, total, ...planned].join('\n'),
          facts.isPaid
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
  } satisfies Paragraphs;
}

function inEnglish({ shop, customer, deliverAt, ...facts }: Facts) {
  const greeting = `Hello ${customer},`;
  const reference = `Ticket number: *${facts.reference}*`;
  const total = `Total: ${facts.total} (${facts.isPaid ? 'paid' : 'not paid yet'})`;
  const planned = deliverAt ? [`Planned delivery: ${deliverAt}`] : [];

  return {
    received: [
      `${greeting}\nWe have received your laundry at ${shop}.`,
      [
        reference,
        total,
        `Expected to be ready: ${facts.promisedAt}`,
        ...planned,
      ].join('\n'),
      `We will send another message when your laundry is ready ${deliverAt ? 'to be delivered' : 'to collect'}.`,
    ],
    ready: deliverAt
      ? [
          `${greeting}\nYour laundry at ${shop} is ready, and we will bring it to you.`,
          [reference, total, ...planned].join('\n'),
          facts.isPaid
            ? 'Thank you!'
            : 'Please pay before we bring your laundry. Thank you!',
        ]
      : [
          `${greeting}\nYour laundry is ready to collect at ${shop}.`,
          [reference, total].join('\n'),
          'Please mention the ticket number when you collect it. Thank you!',
        ],
    on_the_way: [
      `${greeting}\nYour laundry from ${shop} is on its way to you.`,
      [reference, total].join('\n'),
      'Please make sure that someone can receive it. Thank you!',
    ],
    paid: [
      `${greeting}\nWe have received your payment at ${shop}.`,
      [reference, total].join('\n'),
      'Thank you!',
    ],
  } satisfies Paragraphs;
}

/**
 * What a customer reads, in the language of the shop. Someone else may see
 * their phone, so it doesn't say what is in the bag.
 */
export function messageText({
  kind,
  shopName,
  language,
  ticket,
}: MessageDetails): string {
  const { deliverAt, promisedAt, timeZone } = ticket;
  const inWords = (time: Date) => formatTime(time, timeZone, language);

  const facts: Facts = {
    shop: onOneLine(shopName),
    customer: onOneLine(ticket.customerName),
    reference: ticket.reference,
    total: formatRupiah(ticket.totalIdr, language),
    promisedAt: inWords(promisedAt),
    deliverAt: deliverAt && inWords(deliverAt),
    isPaid: ticket.payment !== null,
  };

  const texts = language === 'id' ? inIndonesian(facts) : inEnglish(facts);

  return texts[kind].join('\n\n');
}

/** Every text for an order that doesn't exist. */
export function exampleTexts({
  shopName,
  timeZone,
  language,
}: Pick<ShopAccess, 'shopName' | 'timeZone' | 'language'>) {
  const text = (kind: MessageDetails['kind'], deliverAt: Date | null = null) =>
    messageText({
      kind,
      shopName,
      language,
      ticket: {
        reference: 'W-0123',
        customerName: language === 'id' ? 'Ibu Sari' : 'Sari',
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
