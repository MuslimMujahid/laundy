import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AuthorizeShopService } from '../shop-session/services';
import { ChangeWhatsappDto } from './dto';
import { ConnectWhatsappService } from './services';

/** For an owner, at the shop or elsewhere. */
@Controller('whatsapp')
export class WhatsappController {
  constructor(
    private readonly authorizeShop: AuthorizeShopService,
    private readonly connectWhatsapp: ConnectWhatsappService,
  ) {}

  @Get()
  async status(@Session() session: UserSession) {
    return this.connectWhatsapp.findStatus(
      await this.authorizeShop.owner(session),
    );
  }

  /** Whoever scans the code connects their number to this shop. */
  @Post('qr')
  @HttpCode(HttpStatus.OK)
  async createQr(
    @Session() session: UserSession,
    @Body() { membershipId }: ChangeWhatsappDto,
  ) {
    const access = await this.sameOwner(session, membershipId);

    return { qr: await this.connectWhatsapp.createQr(access) };
  }

  @Post('on')
  @HttpCode(HttpStatus.OK)
  async turnOn(
    @Session() session: UserSession,
    @Body() { membershipId }: ChangeWhatsappDto,
  ) {
    return this.connectWhatsapp.turnOn(
      await this.sameOwner(session, membershipId),
    );
  }

  @Post('off')
  @HttpCode(HttpStatus.OK)
  async turnOff(
    @Session() session: UserSession,
    @Body() { membershipId }: ChangeWhatsappDto,
  ) {
    return this.connectWhatsapp.turnOff(
      await this.sameOwner(session, membershipId),
    );
  }

  private async sameOwner(session: UserSession, membershipId: string) {
    return this.authorizeShop.requireOwnerAs(
      membershipId,
      await this.authorizeShop.member(session),
    );
  }
}
