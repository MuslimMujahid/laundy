import { access, mkdir, open, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import type { Client } from 'pg';
import type { StorageService } from '../../src/infra/storage';
import type { PhotoRecord } from '../../src/database/entities';
import { hashPhoto } from '../../src/shared/photos';
import { runTogether, start } from './tools';

/** Beside the backups. Photos never change, so each is only copied once. */
const PHOTO_DIRECTORY = 'photos';

/** Also keeps anything else in the database from becoming a path. */
const PHOTO_KEY = /^photos\/[0-9a-f-]{36}\/([0-9a-f-]{36})\.jpg$/;

/** Every photo that a payment names. None in a database from before photos. */
export async function listPhotos(client: Client): Promise<PhotoRecord[]> {
  const { rowCount } = await client.query(
    `SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'payment' AND column_name = 'photoKey'`,
  );

  if (!rowCount) {
    return [];
  }

  const { rows } = await client.query<PhotoRecord>(
    `SELECT "photoKey" AS key, "photoHash" AS hash FROM payment
     WHERE "photoKey" IS NOT NULL ORDER BY 1`,
  );

  return rows;
}

const photosBeside = (backupDirectory: string) =>
  path.join(backupDirectory, PHOTO_DIRECTORY);

function fileOf(directory: string, { key }: PhotoRecord): string {
  const id = PHOTO_KEY.exec(key)?.[1];

  if (!id) {
    throw new Error("A payment names a photo in a way that Laundy doesn't");
  }

  return path.join(directory, `${id}.jpg.gpg`);
}

type BackUpPhotosOptions = {
  photos: PhotoRecord[];
  /** Where the backup itself is. */
  directory: string;
  publicKeyFile: string;
  storage: StorageService;
  signal?: AbortSignal;
};

export type PhotoBackup = {
  /** Copied now. The others had been before. */
  copied: number;
  /** Gone from the storage or damaged there, and in no earlier backup. */
  missing: number;
};

/** Writes an encrypted copy of every photo that has none yet. */
export async function backUpPhotos({
  photos,
  directory,
  publicKeyFile,
  storage,
  signal,
}: BackUpPhotosOptions): Promise<PhotoBackup> {
  const target = photosBeside(directory);
  const result: PhotoBackup = { copied: 0, missing: 0 };

  if (photos.length > 0) {
    await mkdir(target, { recursive: true, mode: 0o700 });
  }

  for (const photo of photos) {
    signal?.throwIfAborted();

    const file = fileOf(target, photo);

    if (await exists(file)) {
      continue;
    }

    const jpeg = await storage.read(photo.key);

    if (jpeg && hashPhoto(jpeg) === photo.hash) {
      await encrypt(jpeg, { file, publicKeyFile, signal });
      result.copied += 1;
    } else {
      result.missing += 1;
    }
  }

  return result;
}

type RestorePhotosOptions = {
  photos: PhotoRecord[];
  /** Where the backup itself is. */
  directory: string;
  /** Null to only find out whether the copies can be read. */
  storage: StorageService | null;
  signal?: AbortSignal;
};

export type RestoredPhotos = {
  /** In the storage now, or readable if there is none. */
  found: number;
  missing: number;
};

/** Puts back every photo that isn't in the storage any more. */
export async function restorePhotos({
  photos,
  directory,
  storage,
  signal,
}: RestorePhotosOptions): Promise<RestoredPhotos> {
  const source = photosBeside(directory);
  const result: RestoredPhotos = { found: 0, missing: 0 };

  for (const photo of photos) {
    signal?.throwIfAborted();

    const isWhole = (jpeg: Buffer | null) =>
      jpeg !== null && hashPhoto(jpeg) === photo.hash;

    if (storage && isWhole(await storage.read(photo.key))) {
      result.found += 1;
      continue;
    }

    const jpeg = await decrypt(fileOf(source, photo), signal);

    if (!jpeg || !isWhole(jpeg)) {
      result.missing += 1;
      continue;
    }

    await storage?.save({
      key: photo.key,
      content: jpeg,
      contentType: 'image/jpeg',
      sha256: photo.hash,
    });

    result.found += 1;
  }

  return result;
}

async function encrypt(
  jpeg: Buffer,
  {
    file,
    publicKeyFile,
    signal,
  }: { file: string; publicKeyFile: string; signal?: AbortSignal },
): Promise<void> {
  const unfinished = `${file}.unfinished`;

  try {
    const gpg = start({
      command: 'gpg',
      args: [
        ...['--batch', '--yes', '--quiet', '--trust-model', 'always'],
        ...['--compress-algo', 'none', '--recipient-file', publicKeyFile],
        ...['--output', unfinished, '--encrypt'],
      ],
    });

    gpg.stdin?.end(jpeg);
    gpg.stdout.resume();
    await runTogether([gpg], Promise.resolve(), signal);

    const handle = await open(unfinished);

    try {
      await handle.chmod(0o600);
      // Otherwise a power cut could leave a finished name on half a file.
      await handle.sync();
    } finally {
      await handle.close();
    }

    await rename(unfinished, file);
  } finally {
    await rm(unfinished, { force: true });
  }
}

/** Null without a copy, or if it is damaged or for another key. */
async function decrypt(
  file: string,
  signal?: AbortSignal,
): Promise<Buffer | null> {
  if (!(await exists(file))) {
    return null;
  }

  const gpg = start(
    { command: 'gpg', args: ['--batch', '--quiet', '--decrypt', file] },
    // GnuPG finds the terminal to ask for a passphrase by its input.
    { input: 'inherit' },
  );

  const parts: Buffer[] = [];

  gpg.stdout.on('data', (part: Buffer) => parts.push(part));

  try {
    await runTogether([gpg], Promise.resolve(), signal);
  } catch {
    signal?.throwIfAborted();

    return null;
  }

  return Buffer.concat(parts);
}

const exists = (file: string) =>
  access(file).then(
    () => true,
    () => false,
  );
