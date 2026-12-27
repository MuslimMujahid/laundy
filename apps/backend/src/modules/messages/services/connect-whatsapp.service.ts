import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { ShopAccess, WhatsappLink } from '../../../database/entities';
import {
  MESSAGE_REPOSITORY,
  WHATSAPP_REPOSITORY,
  WhatsappUnavailable,
  type IMessageRepository,
  type IWhatsappRepository,
} from '../../../database/interfaces';
import { ApiException, ErrorCodes, conflict } from '../../../shared/errors';
import { exampleTexts } from './message-text';

export type WhatsappStatus = {
  /** Whether customers get messages, as far as the shop is concerned. */
  isOn: boolean;
  link: WhatsappLink | { state: 'not_set_up' } | { state: 'unavailable' };
  /** What customers would read, before the owner decides about it. */
  examples: ReturnType<typeof exampleTexts>;
};

@Injectable()
export class ConnectWhatsappService {
  constructor(
    @Inject(MESSAGE_REPOSITORY)
    private readonly messageRepository: IMessageRepository,
    @Inject(WHATSAPP_REPOSITORY)
    private readonly whatsappRepository: IWhatsappRepository,
  ) {}

  async findStatus(access: ShopAccess): Promise<WhatsappStatus> {
    return describe(access, {
      isOn: access.whatsappSince !== null,
      link: await this.findLink(access),
    });
  }

  /** A QR code for the shop's phone, or null if it is connected already. */
  async createQr(access: ShopAccess) {
    this.requireSetUp();

    const qr = await orUnavailable(this.whatsappRepository.createQr(access));

    return qr
      ? {
          png: qr.png.toString('base64'),
          expiresInSeconds: qr.expiresInSeconds,
        }
      : null;
  }

  /** From now on, for tickets that are saved or get ready from now on. */
  async turnOn(access: ShopAccess): Promise<WhatsappStatus> {
    this.requireSetUp();

    const link = await orUnavailable(this.whatsappRepository.findLink(access));

    if (link.state !== 'linked') {
      throw conflict(
        ErrorCodes.WHATSAPP_NOT_LINKED,
        "The shop's number isn't connected with WhatsApp",
      );
    }

    await this.messageRepository.setWhatsappSince(
      access,
      access.whatsappSince ?? new Date(),
    );

    return describe(access, { isOn: true, link });
  }

  /** Stops the messages first, so they also stop if WhatsApp can't be reached. */
  async turnOff(access: ShopAccess): Promise<WhatsappStatus> {
    await this.messageRepository.setWhatsappSince(access, null);

    if (!this.whatsappRepository.isSetUp) {
      return describe(access, {
        isOn: false,
        link: { state: 'not_set_up' },
      });
    }

    await orUnavailable(this.whatsappRepository.unlink(access));

    return describe(access, { isOn: false, link: { state: 'unlinked' } });
  }

  private async findLink(access: ShopAccess): Promise<WhatsappStatus['link']> {
    if (!this.whatsappRepository.isSetUp) {
      return { state: 'not_set_up' };
    }

    try {
      return await this.whatsappRepository.findLink(access);
    } catch (error) {
      if (error instanceof WhatsappUnavailable) {
        return { state: 'unavailable' };
      }

      throw error;
    }
  }

  private requireSetUp(): void {
    if (!this.whatsappRepository.isSetUp) {
      throw unavailable('WhatsApp is not set up on this server');
    }
  }
}

function describe(
  { shopName, timeZone, language }: ShopAccess,
  status: Omit<WhatsappStatus, 'examples'>,
): WhatsappStatus {
  return {
    ...status,
    examples: exampleTexts({ shopName, timeZone, language }),
  };
}

function unavailable(message: string): ApiException {
  return new ApiException({
    code: ErrorCodes.WHATSAPP_UNAVAILABLE,
    message,
    status: HttpStatus.SERVICE_UNAVAILABLE,
  });
}

async function orUnavailable<T>(answer: Promise<T>): Promise<T> {
  try {
    return await answer;
  } catch (error) {
    throw error instanceof WhatsappUnavailable
      ? unavailable("WhatsApp can't be reached right now")
      : error;
  }
}
