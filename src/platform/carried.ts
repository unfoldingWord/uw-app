import type { Bundled, BundledArchive } from '@lib/ports';
import { ioFailure, messageOf, portError } from './errors';

export type CarriedArchive = BundledArchive & { readonly asset: number };

export type Decompressed = { readonly ok: boolean; readonly rule?: string; readonly bytes?: number };

export type CarriedDevice = {
  locate(asset: number, again: boolean): Promise<string | undefined>;
  exists(uri: string): boolean;
  discard(uri: string): void;
  decodedUri(file: string): string;
  decompress(from: string, to: string, maxBytes: number): Promise<Decompressed>;
};

const largestDecodedBytes = 512 * 1024 * 1024;

function archiveOf(carried: CarriedArchive): BundledArchive {
  return {
    file: carried.file,
    pack: carried.pack,
    row: carried.row,
    publisher: carried.publisher,
    resource: carried.resource,
    language: carried.language,
    tag: carried.tag,
    commit: carried.commit,
    title: carried.title,
    subject: carried.subject,
    published: carried.published,
    bytes: carried.bytes,
  };
}

export function createCarriedBundled(carried: readonly CarriedArchive[], device: CarriedDevice): Bundled {
  const archives = carried.map(archiveOf);
  let decoding: Promise<unknown> = Promise.resolve();

  async function located(found: CarriedArchive): Promise<string> {
    for (const again of [false, true]) {
      let uri: string | undefined;
      try {
        uri = await device.locate(found.asset, again);
      } catch (error) {
        throw portError('files.not-found', `${found.file} did not open: ${messageOf(error)}`);
      }
      if (uri !== undefined && uri !== '' && device.exists(uri)) {
        return uri;
      }
    }
    throw portError('files.not-found', `${found.file} has no file on the device`);
  }

  async function decoded(found: CarriedArchive): Promise<string> {
    const source = await located(found);
    let target: string | undefined;
    let outcome: Decompressed;
    try {
      target = device.decodedUri(found.file);
      outcome = await device.decompress(source, target, largestDecodedBytes);
    } catch (error) {
      if (target !== undefined) {
        device.discard(target);
      }
      throw ioFailure(error, `${found.file} did not decompress`);
    } finally {
      device.discard(source);
    }
    if (!outcome.ok) {
      device.discard(target);
      throw portError(
        'files.io',
        `${found.file} is not one whole compressed archive: ${outcome.rule ?? 'archive-unreadable'}`,
      );
    }
    return target;
  }

  return {
    archives: () => archives,
    open(file) {
      const found = carried.find((item) => item.file === file);
      if (found === undefined) {
        return Promise.reject(portError('files.not-found', `the app carries no ${file}`));
      }
      const opening = decoding.then(() => decoded(found));
      decoding = opening.catch(() => undefined);
      return opening;
    },
  };
}
