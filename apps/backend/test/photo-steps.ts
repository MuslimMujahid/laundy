import { randomBytes } from 'node:crypto';
import {
  DeleteBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  NoSuchBucket,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

/** Begins and ends like a JPEG picture, which is all that the backend checks. */
export const newPhoto = (bytes = 2000) =>
  Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
    randomBytes(bytes - 6),
    Buffer.from([0xff, 0xd9]),
  ]);

/** Looks into the bucket without the backend. */
export function openBucket(bucket = process.env.BACKEND_S3_BUCKET ?? '') {
  const client = new S3Client({
    endpoint: process.env.BACKEND_S3_ENDPOINT,
    region: 'us-east-1',
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.BACKEND_S3_ACCESS_KEY ?? '',
      secretAccessKey: process.env.BACKEND_S3_SECRET_KEY ?? '',
    },
  });

  return {
    /** The keys of a shop's photos. */
    list: async (shopId: string) => {
      const { Contents = [] } = await client
        .send(
          new ListObjectsV2Command({
            Bucket: bucket,
            Prefix: `photos/${shopId}/`,
          }),
        )
        .catch((error: unknown) => {
          // Only the first photo creates it.
          if (error instanceof NoSuchBucket) {
            return { Contents: [] };
          }

          throw error;
        });

      return Contents.map(({ Key }) => Key);
    },
    read: async (key: string) => {
      const { Body } = await client.send(
        new GetObjectCommand({ Bucket: bucket, Key: key }),
      );

      return Buffer.from((await Body?.transformToByteArray()) ?? []);
    },
    replace: (key: string, content: Buffer) =>
      client.send(
        new PutObjectCommand({ Bucket: bucket, Key: key, Body: content }),
      ),
    remove: (key: string) =>
      client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key })),
    /** For a bucket that a test made for itself. */
    removeAll: async () => {
      const { Contents = [] } = await client.send(
        new ListObjectsV2Command({ Bucket: bucket }),
      );

      for (const { Key } of Contents) {
        await client.send(new DeleteObjectCommand({ Bucket: bucket, Key }));
      }

      await client.send(new DeleteBucketCommand({ Bucket: bucket }));
    },
    close: () => client.destroy(),
  };
}
