import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { StorageService } from '../../infra/storage';
import { hashPhoto } from '../../shared/photos';
import type { PhotoRecord, ShopScope } from '../entities';
import type { IPhotoRepository } from '../interfaces';

@Injectable()
export class S3PhotoRepository implements IPhotoRepository {
  constructor(private readonly storage: StorageService) {}

  async save({ shopId }: ShopScope, jpeg: Buffer): Promise<PhotoRecord> {
    const photo = {
      key: `photos/${shopId}/${randomUUID()}.jpg`,
      hash: hashPhoto(jpeg),
    };

    await this.storage.save({
      key: photo.key,
      content: jpeg,
      contentType: 'image/jpeg',
      sha256: photo.hash,
    });

    return photo;
  }

  async read({ key, hash }: PhotoRecord): Promise<Buffer | null> {
    const jpeg = await this.storage.read(key);

    return jpeg && hashPhoto(jpeg) === hash ? jpeg : null;
  }

  remove({ key }: PhotoRecord): Promise<void> {
    return this.storage.remove(key);
  }
}
