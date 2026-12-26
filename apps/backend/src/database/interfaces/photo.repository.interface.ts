import type { PhotoRecord, ShopScope } from '../entities';

/** The photos themselves. Where each belongs is recorded with its payment. */
export interface IPhotoRepository {
  /** Stores it under a new key every time, so that nothing is replaced. */
  save(scope: ShopScope, jpeg: Buffer): Promise<PhotoRecord>;

  /** Null if it is gone, or isn't the photo that was recorded. */
  read(photo: PhotoRecord): Promise<Buffer | null>;

  remove(photo: PhotoRecord): Promise<void>;
}

export const PHOTO_REPOSITORY = Symbol('IPhotoRepository');
