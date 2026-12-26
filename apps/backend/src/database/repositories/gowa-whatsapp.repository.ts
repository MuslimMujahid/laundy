import { Injectable } from '@nestjs/common';
import { WhatsappService, type GowaReply } from '../../infra/whatsapp';
import type {
  SendResult,
  ShopScope,
  WhatsappLink,
  WhatsappQr,
} from '../entities';
import {
  WhatsappUnavailable,
  type IWhatsappRepository,
  type WhatsappMessage,
} from '../interfaces';

const LOOK_UP_MS = 5000;
/** GOWA first connects to WhatsApp, which draws up the code. */
const LINK_MS = 25_000;
const SEND_MS = 30_000;

const toNumber = (value: unknown) =>
  typeof value === 'number' && value > 0 ? value : 0;

/** Every shop has a device of its own in GOWA, with the shop's ID. */
const devicePath = ({ shopId }: ShopScope) => `/devices/${shopId}`;

@Injectable()
export class GowaWhatsappRepository implements IWhatsappRepository {
  constructor(private readonly whatsapp: WhatsappService) {}

  get isSetUp(): boolean {
    return this.whatsapp.isSetUp;
  }

  async findLink(scope: ShopScope): Promise<WhatsappLink> {
    const reply = await this.call('GET', devicePath(scope), LOOK_UP_MS);

    if (reply.code === 'NOT_FOUND') {
      return { state: 'unlinked' };
    }

    const { state, phone_number: phone } = requireSuccess(reply);

    return state === 'logged_in'
      ? { state: 'linked', phone: typeof phone === 'string' ? phone : null }
      : { state: 'unlinked' };
  }

  async createQr(scope: ShopScope): Promise<WhatsappQr | null> {
    const added = await this.call('POST', '/devices', LOOK_UP_MS, {
      device_id: scope.shopId,
    });

    if (added.code !== 'DEVICE_ALREADY_EXISTS') {
      requireSuccess(added);
    }

    const reply = await this.call('GET', `${devicePath(scope)}/login`, LINK_MS);

    // The second one means that it reconnects by itself, without a code.
    if (['ALREADY_LOGGED_IN', 'SESSION_SAVED_ERROR'].includes(reply.code)) {
      return null;
    }

    const { qr_link: link, qr_duration: duration } = requireSuccess(reply);

    // GOWA names itself as this request reached it. Only the path matters.
    const url = typeof link === 'string' ? URL.parse(link) : null;
    const png = url && (await this.download(url.pathname));

    if (!png) {
      throw new WhatsappUnavailable('GOWA gave no QR code');
    }

    return { png, expiresInSeconds: toNumber(duration) || 20 };
  }

  async unlink(scope: ShopScope): Promise<void> {
    const reply = await this.call('DELETE', devicePath(scope), LINK_MS);

    if (reply.code !== 'NOT_FOUND') {
      requireSuccess(reply);
    }
  }

  async send(
    { shopId }: ShopScope,
    { phone, text, key }: WhatsappMessage,
  ): Promise<SendResult> {
    try {
      const reply = await this.whatsapp.call({
        method: 'POST',
        path: '/send/message',
        headers: { 'X-Device-Id': shopId, 'Idempotency-Key': key },
        body: { phone, message: text },
        timeoutMs: SEND_MS,
      });

      return toSendResult(reply);
    } catch (error) {
      return { outcome: 'try_again', reason: nameOf(error), afterSeconds: 0 };
    }
  }

  private async call(
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    timeoutMs: number,
    body?: object,
  ): Promise<GowaReply> {
    try {
      return await this.whatsapp.call({ method, path, timeoutMs, body });
    } catch (error) {
      throw new WhatsappUnavailable(nameOf(error), { cause: error });
    }
  }

  private async download(path: string): Promise<Buffer | null> {
    try {
      return await this.whatsapp.download(path, LOOK_UP_MS);
    } catch (error) {
      throw new WhatsappUnavailable(nameOf(error), { cause: error });
    }
  }
}

/** `TimeoutError`, or `TypeError` without a connection. */
const nameOf = (error: unknown) =>
  error instanceof Error ? error.name : 'unknown error';

function requireSuccess({
  status,
  code,
  results,
}: GowaReply): GowaReply['results'] {
  if (status !== 200 || code !== 'SUCCESS') {
    throw new WhatsappUnavailable(`GOWA answered ${status} ${code}`);
  }

  return results;
}

/** Everything that may still work out is tried again, with the same key. */
function toSendResult({ status, code, results }: GowaReply): SendResult {
  if (status === 200 && code === 'SUCCESS') {
    return { outcome: 'sent' };
  }

  if (code === 'INVALID_JID') {
    return { outcome: 'failed', failure: 'not_on_whatsapp' };
  }

  if (status === 400) {
    return { outcome: 'failed', failure: 'refused' };
  }

  return {
    outcome: 'try_again',
    reason: `${status} ${code}`,
    afterSeconds: toNumber(results.retry_after),
  };
}
