import { Inject, Injectable } from '@nestjs/common';
import type { ShopScope } from '../../../database/entities';
import {
  PAYMENT_REPOSITORY,
  type IPaymentRepository,
} from '../../../database/interfaces';
import { notFound } from '../../../shared/errors';
import { KeepPhotosService } from './keep-photos.service';

@Injectable()
export class FindPhotoService {
  constructor(
    @Inject(PAYMENT_REPOSITORY)
    private readonly paymentRepository: IPaymentRepository,
    private readonly keepPhotos: KeepPhotosService,
  ) {}

  /** The photo of the payment with this action ID, in Base64. */
  async find(scope: ShopScope, actionId: string): Promise<{ jpeg: string }> {
    const photo = await this.paymentRepository.findPhoto(scope, actionId);

    if (!photo) {
      throw notFound('No payment with this ID has a photo');
    }

    const jpeg = await this.keepPhotos.read(photo);

    if (!jpeg) {
      throw notFound('This photo is missing or damaged');
    }

    return { jpeg: jpeg.toString('base64') };
  }
}
