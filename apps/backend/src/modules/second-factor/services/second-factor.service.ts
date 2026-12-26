import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type {
  SecondFactorOwner,
  SecondFactorSetUp,
} from '../../../database/entities';
import {
  SECOND_FACTOR_REPOSITORY,
  SHOP_ACCESS_REPOSITORY,
  type ISecondFactorRepository,
  type IShopAccessRepository,
} from '../../../database/interfaces';
import {
  ApiException,
  badRequest,
  conflict,
  ErrorCodes,
} from '../../../shared/errors';
import { PasswordAttempts } from './password-attempts';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export type SecondFactorStatus = {
  isOn: boolean;
  /** Whether this session may set one up. */
  setUp: 'allowed' | 'not_owner' | 'needs_link';
};

@Injectable()
export class SecondFactorService {
  private readonly passwordAttempts = new PasswordAttempts();

  constructor(
    @Inject(SECOND_FACTOR_REPOSITORY)
    private readonly secondFactorRepository: ISecondFactorRepository,
    @Inject(SHOP_ACCESS_REPOSITORY)
    private readonly shopAccessRepository: IShopAccessRepository,
  ) {}

  async getStatus({ session, user }: UserSession): Promise<SecondFactorStatus> {
    const owner = await this.secondFactorRepository.findOwner(user.id);

    return {
      isOn: owner.isOn,
      setUp: await this.checkSetUp(session.id, user.id, owner),
    };
  }

  /** Nothing is on yet. That takes a first code from the app. */
  async setUp(
    session: UserSession,
    cookie: string,
    password: string,
  ): Promise<SecondFactorSetUp> {
    await this.requireSetUpAllowed(session);

    const { id: userId } = session.user;

    if (this.passwordAttempts.isBlocked(userId)) {
      throw new ApiException({
        code: ErrorCodes.TOO_MANY_REQUEST,
        message: 'Too many wrong passwords. Wait 15 minutes, then try again',
        status: HttpStatus.TOO_MANY_REQUESTS,
      });
    }

    this.passwordAttempts.begin(userId);

    const saved = await this.secondFactorRepository.setUp(cookie, password);

    if (!saved) {
      throw badRequest('The password is incorrect');
    }

    this.passwordAttempts.succeed(userId);

    return saved;
  }

  /** Turns it on, and returns the cookies of the session from now on. */
  async confirm(
    session: UserSession,
    cookie: string,
    code: string,
  ): Promise<string[]> {
    // Again, because whoever may not set it up may not guess the code either.
    await this.requireSetUpAllowed(session);

    const confirmation = await this.secondFactorRepository.confirm(
      cookie,
      code,
    );

    switch (confirmation.result) {
      case 'confirmed':
        return confirmation.cookies;
      case 'wrong_code':
        throw new ApiException({
          code: ErrorCodes.WRONG_CODE,
          message: 'The code is wrong',
          status: HttpStatus.BAD_REQUEST,
        });
      case 'not_started':
        throw conflict(ErrorCodes.CONFLICT, 'Start again with your password');
    }
  }

  private async requireSetUpAllowed(session: UserSession): Promise<void> {
    const { isOn, setUp } = await this.getStatus(session);

    if (setUp !== 'allowed') {
      throw new ApiException({
        code: ErrorCodes.FORBIDDEN,
        message:
          setUp === 'not_owner'
            ? 'Only owners use two-step sign-in'
            : 'This is only possible soon after choosing a password with a link',
        status: HttpStatus.FORBIDDEN,
      });
    }

    if (isOn) {
      throw conflict(ErrorCodes.CONFLICT, 'Two-step sign-in is already on');
    }
  }

  /**
   * A colleague may have seen an owner's password at the counter. With only
   * that, they must not be able to set up their own phone, not even at the
   * shop. A link that was just used shows that it is the owner, and so does a
   * session that began with a code from the phone before.
   */
  private async checkSetUp(
    sessionId: string,
    userId: string,
    { isOwner, passwordChosenAt }: SecondFactorOwner,
  ): Promise<SecondFactorStatus['setUp']> {
    if (!isOwner) {
      return 'not_owner';
    }

    if (
      passwordChosenAt &&
      passwordChosenAt.getTime() > Date.now() - ONE_DAY_MS
    ) {
      return 'allowed';
    }

    const access = await this.shopAccessRepository.find(sessionId, userId);

    return access?.secondFactor ? 'allowed' : 'needs_link';
  }
}
