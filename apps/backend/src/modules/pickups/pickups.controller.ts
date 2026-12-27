import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import type { ShopAccess } from '../../database/entities';
import { AuthorizeShopService } from '../shop-session/services';
import {
  CancelPickupDto,
  ChangePickupDto,
  FindPickupsDto,
  ReceivePickupDto,
  RequestPickupDto,
} from './dto';
import { ChangePickupService, FindPickupsService } from './services';

/** For counter staff at the shop. The addresses go nowhere else. */
@Controller('pickups')
export class PickupsController {
  constructor(
    private readonly authorizeShop: AuthorizeShopService,
    private readonly findPickups: FindPickupsService,
    private readonly changePickup: ChangePickupService,
  ) {}

  /** The open requests, and those that ended today. */
  @Get()
  async list(
    @Session() session: UserSession,
    @Query() { membershipId }: FindPickupsDto,
  ) {
    return this.findPickups.current(
      await this.requireCounter(session, membershipId),
    );
  }

  @Get(':pickupId')
  async find(
    @Session() session: UserSession,
    @Param('pickupId', ParseUUIDPipe) pickupId: string,
    @Query() { membershipId }: FindPickupsDto,
  ) {
    return this.findPickups.one(
      await this.requireCounter(session, membershipId),
      pickupId,
    );
  }

  @Post()
  request(@Session() session: UserSession, @Body() body: RequestPickupDto) {
    return this.changePickup.request(session, {
      ...body,
      pickupAt: new Date(body.pickupAt),
    });
  }

  @Post(':pickupId/changes')
  @HttpCode(HttpStatus.OK)
  change(
    @Session() session: UserSession,
    @Param('pickupId', ParseUUIDPipe) pickupId: string,
    @Body() body: ChangePickupDto,
  ) {
    return this.changePickup.change(session, {
      ...body,
      pickupId,
      pickupAt: new Date(body.pickupAt),
    });
  }

  @Post(':pickupId/arrival')
  @HttpCode(HttpStatus.OK)
  receive(
    @Session() session: UserSession,
    @Param('pickupId', ParseUUIDPipe) pickupId: string,
    @Body() body: ReceivePickupDto,
  ) {
    return this.changePickup.receive(session, { ...body, pickupId });
  }

  @Post(':pickupId/cancellation')
  @HttpCode(HttpStatus.OK)
  cancel(
    @Session() session: UserSession,
    @Param('pickupId', ParseUUIDPipe) pickupId: string,
    @Body() body: CancelPickupDto,
  ) {
    return this.changePickup.cancel(session, { ...body, pickupId });
  }

  private async requireCounter(
    session: UserSession,
    membershipId: string,
  ): Promise<ShopAccess> {
    return this.authorizeShop.requireAtShopAs(
      membershipId,
      await this.authorizeShop.member(session),
      ['counter'],
    );
  }
}
