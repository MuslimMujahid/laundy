import { randomInt } from 'node:crypto';
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';

type Reply = { status: number; code: string; results?: object };

export type SentMessage = { phone: string; message: string; key: string };

/** What GOWA does with the next messages of a shop. */
export type SendBehavior =
  /** The connection breaks before GOWA has read anything. */
  | 'off'
  /** GOWA sends the message, but its reply never arrives. */
  | 'lost reply'
  | Reply;

const USER = 'laundy';
const PASSWORD = 'fake-password';
const QR_PATH = '/statics/qrcode/scan-qr-test.png';

export const QR_CODE = Buffer.from('a picture of a code');

/** The devices, by the shop that they belong to. */
const devices = new Map<string, { phone: string | null }>();
const behaviors = new Map<string, SendBehavior>();
const sent = new Map<string, SentMessage[]>();
const attempts = new Map<string, number>();
let isOff = false;

/** GOWA as far as Laundy uses it. It keeps messages instead of sending them. */
export const fakeGowa = {
  devices,
  setBehavior(shopId: string, behavior: SendBehavior | null) {
    if (behavior) {
      behaviors.set(shopId, behavior);
    } else {
      behaviors.delete(shopId);
    }
  },
  /** For everything, not only for sending. */
  setOff(value: boolean) {
    isOff = value;
  },
  /** What customers of this shop got. */
  sentBy: (shopId: string) => sent.get(shopId) ?? [],
  attemptsBy: (shopId: string) => attempts.get(shopId) ?? 0,
  close: () => server.close(),
};

const server = createServer((request, response) => {
  handle(request, response).catch(() => response.destroy());
});

// Below the ports that the system hands out by itself.
const port = randomInt(20_000, 32_000);

server.listen(port, '127.0.0.1');

// Import this before anything else: the app reads the address as soon as its
// module is loaded.
process.env.BACKEND_WHATSAPP_URL = `http://127.0.0.1:${port}`;
process.env.BACKEND_WHATSAPP_USER = USER;
process.env.BACKEND_WHATSAPP_PASSWORD = PASSWORD;

async function readBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];

  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }

  return chunks.length > 0
    ? JSON.parse(Buffer.concat(chunks).toString())
    : null;
}

async function handle(request: IncomingMessage, response: ServerResponse) {
  const body = await readBody(request);
  const credentials = Buffer.from(`${USER}:${PASSWORD}`).toString('base64');

  if (isOff) {
    response.destroy();
  } else if (request.headers.authorization !== `Basic ${credentials}`) {
    response.writeHead(401).end('Unauthorized');
  } else if (request.url === QR_PATH) {
    response.writeHead(200, { 'Content-Type': 'image/png' }).end(QR_CODE);
  } else if (request.url === '/send/message') {
    send(request, body as { phone: string; message: string }, response);
  } else {
    write(response, answer(request, body));
  }
}

function write(response: ServerResponse, { status, code, results }: Reply) {
  response
    .writeHead(status, { 'Content-Type': 'application/json' })
    .end(JSON.stringify({ status, code, message: code, results }));
}

function send(
  { headers }: IncomingMessage,
  { phone, message }: { phone: string; message: string },
  response: ServerResponse,
) {
  const shopId = String(headers['x-device-id']);
  const key = String(headers['idempotency-key']);
  const behavior = behaviors.get(shopId);

  attempts.set(shopId, (attempts.get(shopId) ?? 0) + 1);

  if (behavior === 'off') {
    response.destroy();

    return;
  }

  if (typeof behavior === 'object') {
    write(response, behavior);

    return;
  }

  const messages = fakeGowa.sentBy(shopId);

  if (!messages.some((earlier) => earlier.key === key)) {
    sent.set(shopId, [...messages, { phone, message, key }]);
  }

  if (behavior === 'lost reply') {
    response.destroy();
  } else {
    write(response, {
      status: 200,
      code: 'SUCCESS',
      results: { message_id: '3EB0', status: 'sent' },
    });
  }
}

function answer({ method, url = '', headers }: IncomingMessage, body: unknown) {
  if (method === 'POST' && url === '/devices') {
    const { device_id: id } = body as { device_id: string };

    if (devices.has(id)) {
      return { status: 409, code: 'DEVICE_ALREADY_EXISTS' };
    }

    devices.set(id, { phone: null });

    return { status: 200, code: 'SUCCESS', results: { id } };
  }

  const [, , id = '', action] = url.split('/');
  const device = devices.get(id);

  if (!device) {
    return { status: 404, code: 'NOT_FOUND' };
  }

  if (action === 'login') {
    return device.phone
      ? { status: 400, code: 'ALREADY_LOGGED_IN' }
      : {
          status: 200,
          code: 'SUCCESS',
          results: {
            device_id: id,
            qr_link: `http://${headers.host}${QR_PATH}`,
            qr_duration: 30,
          },
        };
  }

  if (method === 'DELETE') {
    devices.delete(id);

    return { status: 200, code: 'SUCCESS' };
  }

  return {
    status: 200,
    code: 'SUCCESS',
    results: {
      id,
      phone_number: device.phone ?? '',
      state: device.phone ? 'logged_in' : 'disconnected',
    },
  };
}
