import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { RecoveringShop, Recovery } from '../../../database/entities';
import {
  RECOVERY_REPOSITORY,
  type IRecoveryRepository,
} from '../../../database/interfaces';
import { badRequest } from '../../../shared/errors';

export type BeginRecoveryInput = {
  /** Repeated by the operator, because this ends everyone's password. */
  database: string;
  /** Only for a database without the mark of `db:restore`. */
  recordsUntil: Date | null;
};

export type BegunRecovery = Recovery & { shops: RecoveringShop[] };

/** The steps since then are the lowest ticket number after a recovery. */
const NUMBERING_STARTED_AT = Date.UTC(2026, 11, 1);
const NUMBERING_STEP_MS = 10_000;

/** For the operator's command only. No endpoint may reach this. */
@Injectable()
export class RecoveryService {
  constructor(
    @Inject(RECOVERY_REPOSITORY)
    private readonly recoveryRepository: IRecoveryRepository,
    private readonly config: ConfigService,
  ) {}

  /** Fails on restored records, which nobody may use yet as they are. */
  async requireBegun(): Promise<void> {
    if (await this.recoveryRepository.hasRestoreMark()) {
      throw new Error(
        'This database was restored from a backup. Run shop:begin-recovery first',
      );
    }
  }

  /** Makes restored records safe to use, for every shop at once. */
  async begin({
    database,
    recordsUntil: givenTime,
  }: BeginRecoveryInput): Promise<BegunRecovery> {
    const configured = this.config.getOrThrow<string>('BACKEND_DB_NAME');

    if (database !== configured) {
      throw badRequest(
        `BACKEND_DB_NAME is ${configured}, not ${database}. Nothing was changed`,
      );
    }

    if (!(await this.recoveryRepository.canRecover())) {
      throw badRequest(
        'This database is from an older version of Laundy. Run db:migrate:deploy on it first',
      );
    }

    return this.recoveryRepository.runRecovery(async (recovery) => {
      await recovery.lockShops();

      const recordsUntil = chooseTime(
        await recovery.takeRestoreMark(),
        givenTime,
      );

      const startedAt = new Date();

      if (recordsUntil >= startedAt) {
        throw badRequest('The records can only end before now');
      }

      const shops = await recovery.begin({
        recordsUntil,
        startedAt,
        lowestTicketNumber: toTicketNumber(startedAt),
      });

      return { recordsUntil, startedAt, shops };
    });
  }
}

function chooseTime(marked: Date | null, given: Date | null): Date {
  if (marked && given) {
    throw badRequest(
      'This database knows its backup. Leave out --records-until',
    );
  }

  const recordsUntil = marked ?? given;

  if (!recordsUntil) {
    throw badRequest(
      "This database wasn't restored by db:restore. If it did come from another backup, say until when it has records with --records-until",
    );
  }

  return recordsUntil;
}

/**
 * Nobody knows the last number that was given out before the loss. The clock is
 * always ahead of it, unless a shop takes in more than six orders a minute, day
 * and night. That also holds when the records are lost again soon afterwards.
 */
function toTicketNumber(time: Date): number {
  return Math.floor(
    (time.getTime() - NUMBERING_STARTED_AT) / NUMBERING_STEP_MS,
  );
}
