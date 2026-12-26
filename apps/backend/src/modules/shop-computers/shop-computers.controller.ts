import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import {
  AuthService,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';
import type { ShopComputer } from '../../database/entities';
import {
  SHOP_COMPUTER_COOKIE,
  SHOP_COMPUTER_COOKIE_AGE,
} from '../../shared/sessions';
import { RegisterShopComputerDto, RemoveShopComputerDto } from './dto';
import {
  ListShopComputersService,
  RegisterShopComputerService,
  RemoveShopComputerService,
} from './services';

const toResponse = (computer: ShopComputer, currentId: string | null) => ({
  id: computer.id,
  name: computer.name,
  registeredAt: computer.registeredAt,
  registeredBy: computer.registeredBy,
  removedAt: computer.removedAt,
  removedBy: computer.removedBy,
  isCurrent: computer.id === currentId,
});

@Controller('shop-computers')
export class ShopComputersController {
  constructor(
    private readonly listShopComputers: ListShopComputersService,
    private readonly registerShopComputer: RegisterShopComputerService,
    private readonly removeShopComputer: RemoveShopComputerService,
    private readonly authService: AuthService,
  ) {}

  @Get()
  async list(@Session() session: UserSession) {
    const { computers, currentId } = await this.listShopComputers.list(session);

    return computers.map((computer) => toResponse(computer, currentId));
  }

  @Post()
  async register(
    @Session() session: UserSession,
    @Body() body: RegisterShopComputerDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { computer, key } = await this.registerShopComputer.register(
      session,
      body,
    );

    await this.setKey(response, key);

    // This session stays elsewhere. Only signing in again is at the shop.
    return toResponse(computer, null);
  }

  @Post(':computerId/remove')
  @HttpCode(HttpStatus.OK)
  async remove(
    @Session() session: UserSession,
    @Param('computerId', ParseUUIDPipe) computerId: string,
    @Body() { membershipId }: RemoveShopComputerDto,
  ) {
    const { computer, currentId } = await this.removeShopComputer.remove(
      session,
      { membershipId, computerId },
    );

    return toResponse(computer, currentId);
  }

  /** Better Auth reads this cookie when someone signs in, so it names it. */
  private async setKey(response: Response, key: string): Promise<void> {
    const { createAuthCookie } = await this.authService.instance.$context;

    const { name, attributes } = createAuthCookie(
      SHOP_COMPUTER_COOKIE,
      SHOP_COMPUTER_COOKIE_AGE,
    );

    response.cookie(name, key, {
      httpOnly: attributes.httpOnly,
      secure: attributes.secure,
      sameSite: 'lax',
      path: attributes.path,
      domain: attributes.domain,
      // Express counts in milliseconds.
      maxAge: SHOP_COMPUTER_COOKIE_AGE.maxAge * 1000,
    });
  }
}
