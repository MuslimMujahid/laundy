import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

type NewObject = {
  key: string;
  content: Uint8Array;
  contentType: string;
  /** Hexadecimal. The storage refuses content that arrives differently. */
  sha256: string;
};

const isNamed = (error: unknown, ...names: string[]) =>
  error instanceof S3ServiceException && names.includes(error.name);

/**
 * Files in the bucket that `BACKEND_S3_*` names, on Versity S3 Gateway or any
 * other service that speaks S3. Laundy starts without it, because most of the
 * work at a shop doesn't need it.
 */
@Injectable()
export class StorageService implements OnModuleDestroy {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(config: ConfigService) {
    this.bucket = config.getOrThrow<string>('BACKEND_S3_BUCKET');

    this.client = new S3Client({
      endpoint: config.getOrThrow<string>('BACKEND_S3_ENDPOINT'),
      region: config.getOrThrow<string>('BACKEND_S3_REGION'),
      credentials: {
        accessKeyId: config.getOrThrow<string>('BACKEND_S3_ACCESS_KEY'),
        secretAccessKey: config.getOrThrow<string>('BACKEND_S3_SECRET_KEY'),
      },
      // The bucket is part of the path, so it needs no address of its own.
      forcePathStyle: true,
      // Together less than the 15 seconds that a browser waits for an answer.
      maxAttempts: 2,
      requestHandler: {
        connectionTimeout: 1500,
        requestTimeout: 5000,
        throwOnRequestTimeout: true,
      },
    });
  }

  onModuleDestroy(): void {
    this.client.destroy();
  }

  /** Creates the bucket together with the first file in it. */
  async save(object: NewObject): Promise<void> {
    try {
      await this.put(object);
    } catch (error) {
      if (!isNamed(error, 'NoSuchBucket')) {
        throw error;
      }

      await this.createBucket();
      await this.put(object);
    }
  }

  /** Null if there is no such file. */
  async read(key: string): Promise<Buffer | null> {
    try {
      const { Body } = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      );

      return Body ? Buffer.from(await Body.transformToByteArray()) : null;
    } catch (error) {
      if (isNamed(error, 'NoSuchKey', 'NoSuchBucket')) {
        return null;
      }

      throw error;
    }
  }

  async remove(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }

  private async put({ key, content, contentType, sha256 }: NewObject) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: content,
        ContentType: contentType,
        ChecksumSHA256: Buffer.from(sha256, 'hex').toString('base64'),
      }),
    );
  }

  private async createBucket(): Promise<void> {
    try {
      await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
    } catch (error) {
      // Another request may have created it at the same time.
      if (!isNamed(error, 'BucketAlreadyOwnedByYou', 'BucketAlreadyExists')) {
        throw error;
      }
    }
  }
}
