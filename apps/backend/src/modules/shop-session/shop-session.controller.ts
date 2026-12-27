import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { IDLE_MINUTES } from '../../shared/sessions';
import { ChooseLanguageDto } from './dto';
import {
  AuthorizeShopService,
  ChooseLanguageService,
  RecordActivityService,
} from './services';

@Controller('shop-session')
export class ShopSessionController {
  constructor(
    private readonly authorizeShop: AuthorizeShopService,
    private readonly recordActivity: RecordActivityService,
    private readonly chooseLanguage: ChooseLanguageService,
  ) {}

  @Get()
  async get(@Session() session: UserSession) {
    const access = await this.authorizeShop.open(session);

    return {
      shop: {
        id: access.shopId,
        name: access.shopName,
        timeZone: access.timeZone,
        operatingMode: access.operatingMode,
        sendsWhatsapp: access.whatsappSince !== null,
        offersDelivery: access.offersDelivery,
        offersPickup: access.offersPickup,
        hasOpenPickups: access.hasOpenPickups,
      },
      membershipId: access.membershipId,
      staffName: session.user.name,
      roles: access.roles,
      language: access.language,
      context: access.computer ? 'shop' : 'remote',
      computerName: access.computer?.name ?? null,
      idleMinutes: access.computer ? IDLE_MINUTES : null,
      secondFactor: access.secondFactor,
      recoveries: await this.authorizeShop.findRecoveries(access),
    };
  }

  @Post('activity')
  @HttpCode(HttpStatus.NO_CONTENT)
  activity(@Session() session: UserSession): Promise<void> {
    return this.recordActivity.record(session);
  }

  @Put('language')
  @HttpCode(HttpStatus.NO_CONTENT)
  language(
    @Session() session: UserSession,
    @Body() dto: ChooseLanguageDto,
  ): Promise<void> {
    return this.chooseLanguage.choose(session, dto);
  }
}
