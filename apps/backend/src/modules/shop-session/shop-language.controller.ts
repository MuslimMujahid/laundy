import { Body, Controller, HttpCode, HttpStatus, Put } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { SetShopLanguageDto } from './dto';
import { SetShopLanguageService } from './services';

/** `GET /shop-session` returns it, because every page needs it. */
@Controller('shop-language')
export class ShopLanguageController {
  constructor(private readonly setShopLanguage: SetShopLanguageService) {}

  @Put()
  @HttpCode(HttpStatus.NO_CONTENT)
  set(
    @Session() session: UserSession,
    @Body() dto: SetShopLanguageDto,
  ): Promise<void> {
    return this.setShopLanguage.set(session, dto);
  }
}
