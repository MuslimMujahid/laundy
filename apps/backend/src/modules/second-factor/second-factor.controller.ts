import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Res,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';
import { ConfirmSecondFactorDto, SetUpSecondFactorDto } from './dto';
import { SecondFactorService } from './services';

@Controller('second-factor')
export class SecondFactorController {
  constructor(private readonly secondFactor: SecondFactorService) {}

  @Get()
  get(@Session() session: UserSession) {
    return this.secondFactor.getStatus(session);
  }

  @Post('set-up')
  setUp(
    @Session() session: UserSession,
    @Headers('cookie') cookie: string,
    @Body() { password }: SetUpSecondFactorDto,
  ) {
    return this.secondFactor.setUp(session, cookie, password);
  }

  @Post('confirm')
  @HttpCode(HttpStatus.NO_CONTENT)
  async confirm(
    @Session() session: UserSession,
    @Headers('cookie') cookie: string,
    @Body() { code }: ConfirmSecondFactorDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    response.append(
      'Set-Cookie',
      await this.secondFactor.confirm(session, cookie, code),
    );
  }
}
