import { Module } from '@nestjs/common';
import {
  PAYMENT_REPOSITORY,
  PHOTO_REPOSITORY,
} from '../../database/interfaces';
import {
  PrismaPaymentRepository,
  S3PhotoRepository,
} from '../../database/repositories';
import { ShopSessionModule } from '../shop-session/shop-session.module';
import { PaymentsController } from './payments.controller';
import {
  FindPhotoService,
  KeepPhotosService,
  SummarizeDayService,
} from './services';

@Module({
  imports: [ShopSessionModule],
  controllers: [PaymentsController],
  providers: [
    { provide: PAYMENT_REPOSITORY, useClass: PrismaPaymentRepository },
    { provide: PHOTO_REPOSITORY, useClass: S3PhotoRepository },
    FindPhotoService,
    KeepPhotosService,
    SummarizeDayService,
  ],
  exports: [KeepPhotosService],
})
export class PaymentsModule {}
