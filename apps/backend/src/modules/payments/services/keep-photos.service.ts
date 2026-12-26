import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type { PhotoRecord, ShopScope } from '../../../database/entities';
import {
  PHOTO_REPOSITORY,
  type IPhotoRepository,
} from '../../../database/interfaces';
import { ApiException, ErrorCodes } from '../../../shared/errors';

/** Photos of payments, which aren't in the database. */
@Injectable()
export class KeepPhotosService {
  private readonly logger = new Logger(KeepPhotosService.name);

  constructor(
    @Inject(PHOTO_REPOSITORY)
    private readonly photoRepository: IPhotoRepository,
  ) {}

  /**
   * Stores a photo while `work` records its payment. The photo comes first, so
   * a payment never names one that isn't there. It is deleted again if `work`
   * was refused, or doesn't need it.
   */
  async during<T extends { isRepeat: boolean }>(
    scope: ShopScope,
    jpeg: Buffer,
    work: (photo: PhotoRecord) => Promise<T>,
  ): Promise<T> {
    const photo = await this.photoRepository
      .save(scope, jpeg)
      .catch((error: unknown) =>
        this.refuse(
          error,
          "The photo can't be stored right now. Try again, or record the payment without a photo",
        ),
      );

    try {
      const result = await work(photo);

      // The payment has the photo from the first request.
      if (result.isRepeat) {
        await this.discard(photo);
      }

      return result;
    } catch (error) {
      // After any other failure, the payment may have been saved all the same.
      if (error instanceof ApiException) {
        await this.discard(photo);
      }

      throw error;
    }
  }

  /** Null if it is gone, or isn't the photo that was recorded. */
  read(photo: PhotoRecord): Promise<Buffer | null> {
    return this.photoRepository
      .read(photo)
      .catch((error: unknown) =>
        this.refuse(error, "The photos can't be reached right now"),
      );
  }

  /** What became of the payment matters more than a photo that is left over. */
  private async discard(photo: PhotoRecord): Promise<void> {
    try {
      await this.photoRepository.remove(photo);
    } catch (error) {
      this.logger.warn(
        `${photo.key} has no payment, and couldn't be deleted: ${describe(error)}`,
      );
    }
  }

  private refuse(error: unknown, message: string): never {
    this.logger.error(`The photo storage failed: ${describe(error)}`);

    throw new ApiException({
      code: ErrorCodes.PHOTO_STORAGE_UNAVAILABLE,
      message,
      status: HttpStatus.SERVICE_UNAVAILABLE,
    });
  }
}

/** Some errors of the network have only a name or code. */
function describe(error: unknown): string {
  if (!(error instanceof Error)) {
    return 'unknown reason';
  }

  const { code } = error as { code?: unknown };

  return [error.name, code, error.message]
    .filter((part) => typeof part === 'string' && part !== '')
    .join(' ');
}
