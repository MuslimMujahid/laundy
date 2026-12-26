import { Injectable } from '@nestjs/common';
import { AuthService } from '@thallesp/nestjs-better-auth';
import { APIError } from 'better-auth/api';
import type { Auth } from '../../infra/auth';
import { PrismaService } from '../../infra/prisma';
import {
  SecondFactorConfirmation,
  SecondFactorOwner,
  SecondFactorSetUp,
} from '../entities';
import type { ISecondFactorRepository } from '../interfaces';

const codeOf = (error: unknown) =>
  error instanceof APIError ? error.body?.code : undefined;

@Injectable()
export class PrismaSecondFactorRepository implements ISecondFactorRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService<Auth>,
  ) {}

  async findOwner(userId: string): Promise<SecondFactorOwner> {
    const { twoFactorEnabled, memberships, accounts } =
      await this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: {
          twoFactorEnabled: true,
          memberships: {
            where: { active: true, roles: { some: { role: 'owner' } } },
            select: { id: true },
          },
          accounts: {
            where: { password: { not: null } },
            select: { updatedAt: true },
          },
        },
      });

    const chosenAt = accounts[0]?.updatedAt ?? null;
    const ownerSince = await this.findOwnerSince(memberships);

    return {
      isOwner: memberships.length > 0,
      isOn: twoFactorEnabled ?? false,
      passwordChosenAt:
        chosenAt && (!ownerSince || chosenAt > ownerSince) ? chosenAt : null,
    };
  }

  /** When they last became an owner, or null if they always were one. */
  private async findOwnerSince(
    memberships: { id: string }[],
  ): Promise<Date | null> {
    const changes = await this.prisma.staffChange.findMany({
      where: { membershipId: { in: memberships.map(({ id }) => id) } },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true, active: true, roles: true },
    });

    const before = changes.findIndex(
      ({ active, roles }) => !active || !roles.includes('owner'),
    );

    return changes[before - 1]?.createdAt ?? null;
  }

  async setUp(
    cookie: string,
    password: string,
  ): Promise<SecondFactorSetUp | null> {
    try {
      const result = await this.authService.api.enableTwoFactor({
        headers: { cookie },
        body: { password, method: 'totp' },
      });

      if (result.method !== 'totp') {
        throw new Error('Better Auth set up another method than an app');
      }

      return { uri: result.totpURI, recoveryCodes: result.backupCodes };
    } catch (error) {
      if (codeOf(error) === 'INVALID_PASSWORD') {
        return null;
      }

      throw error;
    }
  }

  async confirm(
    cookie: string,
    code: string,
  ): Promise<SecondFactorConfirmation> {
    try {
      const { headers } = await this.authService.api.verifyTOTP({
        headers: { cookie },
        body: { code },
        returnHeaders: true,
      });

      return { result: 'confirmed', cookies: headers.getSetCookie() };
    } catch (error) {
      switch (codeOf(error)) {
        case 'INVALID_CODE':
          return { result: 'wrong_code' };
        case 'TOTP_NOT_ENABLED':
          return { result: 'not_started' };
        default:
          throw error;
      }
    }
  }
}
