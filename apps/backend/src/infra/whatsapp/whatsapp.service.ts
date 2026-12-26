import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

type GowaRequest = {
  method: 'GET' | 'POST' | 'DELETE';
  path: string;
  headers?: Record<string, string>;
  body?: object;
  timeoutMs: number;
};

export type GowaReply = {
  status: number;
  /** Such as `SUCCESS` or `DEVICE_NOT_READY`. */
  code: string;
  results: Record<string, unknown>;
};

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : {};

/**
 * Talks to GOWA, a WhatsApp client with an HTTP API, at `BACKEND_WHATSAPP_URL`:
 * https://github.com/aldinokemal/go-whatsapp-web-multidevice
 * Laundy runs without it, and then no customer gets messages.
 */
@Injectable()
export class WhatsappService {
  private readonly url: string | null;
  private readonly authorization: string;

  constructor(config: ConfigService) {
    this.url = config.get<string>('BACKEND_WHATSAPP_URL') ?? null;

    const user = config.get<string>('BACKEND_WHATSAPP_USER') ?? '';
    const password = config.get<string>('BACKEND_WHATSAPP_PASSWORD') ?? '';

    this.authorization = `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;
  }

  get isSetUp(): boolean {
    return this.url !== null;
  }

  /** Rejects only if there is no complete reply in time. */
  async call(request: GowaRequest): Promise<GowaReply> {
    const response = await this.fetch(request);
    const text = await response.text();
    let reply: Record<string, unknown> = {};

    try {
      reply = asRecord(JSON.parse(text));
    } catch {
      // A proxy in between answers in HTML. The status says enough.
    }

    return {
      status: response.status,
      code: typeof reply.code === 'string' ? reply.code : '',
      results: asRecord(reply.results),
    };
  }

  /** Null unless there is a file at this path. */
  async download(path: string, timeoutMs: number): Promise<Buffer | null> {
    const response = await this.fetch({ method: 'GET', path, timeoutMs });
    const content = Buffer.from(await response.arrayBuffer());

    return response.ok ? content : null;
  }

  private fetch({ method, path, headers, body, timeoutMs }: GowaRequest) {
    if (this.url === null) {
      throw new Error('BACKEND_WHATSAPP_URL is not set');
    }

    return fetch(new URL(path, this.url), {
      method,
      headers: {
        Authorization: this.authorization,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body && JSON.stringify(body),
      // The password must not follow to another address.
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
  }
}
