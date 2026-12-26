import { Module } from '@nestjs/common';
import { RECOVERY_REPOSITORY } from '../../database/interfaces';
import { PrismaRecoveryRepository } from '../../database/repositories';
import { RecoveryService } from './services';

/** Has no controller, because only the operator may begin a recovery. */
@Module({
  providers: [
    { provide: RECOVERY_REPOSITORY, useClass: PrismaRecoveryRepository },
    RecoveryService,
  ],
})
export class RecoveryModule {}
