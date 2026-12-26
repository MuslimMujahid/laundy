import { Body, Controller, Get, Post } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import type { ShopDetails } from '../../database/entities';
import { AuthorizeShopService } from '../shop-session/services';
import { SetShopDetailsDto } from './dto';
import { GetShopDetailsService, SetShopDetailsService } from './services';

/** A shop that never filled anything in has version 0. */
const toResponse = (details: ShopDetails | null) => ({
  version: details?.version ?? 0,
  address: details?.address ?? null,
  phone: details?.phone ?? null,
  terms: details?.terms ?? null,
  setAt: details?.setAt ?? null,
  staffName: details?.staffName ?? null,
});

@Controller('shop-details')
export class ShopDetailsController {
  constructor(
    private readonly authorizeShop: AuthorizeShopService,
    private readonly getShopDetails: GetShopDetailsService,
    private readonly setShopDetails: SetShopDetailsService,
  ) {}

  /** For everyone at the shop, because they are on every nota. */
  @Get()
  async get(@Session() session: UserSession) {
    const access = await this.authorizeShop.member(session);

    return toResponse(await this.getShopDetails.ifAny(access));
  }

  @Post()
  async set(@Session() session: UserSession, @Body() body: SetShopDetailsDto) {
    return toResponse(await this.setShopDetails.set(session, body));
  }
}
