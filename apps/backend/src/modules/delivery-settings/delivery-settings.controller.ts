import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import type { DeliverySettings } from '../../database/entities';
import { AuthorizeShopService } from '../shop-session/services';
import { FindDeliverySettingsDto, SaveDeliverySettingsDto } from './dto';
import {
  GetDeliverySettingsService,
  SaveDeliverySettingsService,
} from './services';

/** What the owner sees. A shop that never saved any has version 0. */
const toBody = (settings: DeliverySettings | null) => ({
  version: settings?.version ?? 0,
  offersDelivery: settings?.offersDelivery ?? false,
  offersPickup: settings?.offersPickup ?? false,
  fees: settings?.fees ?? [],
  savedAt: settings?.savedAt ?? null,
  staffName: settings?.staffName ?? null,
});

/** For an owner, at the shop or elsewhere. Staff get the fees with the rates. */
@Controller('delivery-settings')
export class DeliverySettingsController {
  constructor(
    private readonly authorizeShop: AuthorizeShopService,
    private readonly getSettings: GetDeliverySettingsService,
    private readonly saveSettings: SaveDeliverySettingsService,
  ) {}

  @Get()
  async find(
    @Session() session: UserSession,
    @Query() { membershipId }: FindDeliverySettingsDto,
  ) {
    return toBody(
      await this.getSettings.ifAny(
        this.authorizeShop.requireOwnerAs(
          membershipId,
          await this.authorizeShop.member(session),
        ),
      ),
    );
  }

  @Post()
  async save(
    @Session() session: UserSession,
    @Body() body: SaveDeliverySettingsDto,
  ) {
    return toBody(await this.saveSettings.save(session, body));
  }
}
