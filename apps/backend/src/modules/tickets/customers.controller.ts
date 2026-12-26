import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AuthorizeShopService } from '../shop-session/services';
import { SearchCustomersDto } from './dto';
import { SearchCustomersService } from './services';

@Controller('customers')
export class CustomersController {
  constructor(
    private readonly authorizeShop: AuthorizeShopService,
    private readonly searchCustomers: SearchCustomersService,
  ) {}

  /**
   * For whoever takes in orders. A POST, because customer details in an address
   * would end up in logs.
   */
  @Post('search')
  @HttpCode(HttpStatus.OK)
  async search(
    @Session() session: UserSession,
    @Body() { membershipId, query }: SearchCustomersDto,
  ) {
    const access = this.authorizeShop.requireAtShopAs(
      membershipId,
      await this.authorizeShop.member(session),
      ['counter'],
    );

    return this.searchCustomers.search(access, query);
  }
}
