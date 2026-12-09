import { promisify } from 'node:util';
import { brotliCompress, brotliDecompressSync, constants } from 'node:zlib';
import { zipSync, type Zippable } from 'fflate';
import { defaultArchiveLimits } from '@lib/burrito/archive';
import { utf8, type BurritoFiles } from '@lib/burrito/files';

export const carriedExtension = 'br';

const brotliQuality = 10;

const brotliWindow = 24;

export const carryRecipe = `uw-carried 1: stored zip, brotli quality ${brotliQuality} window ${brotliWindow}`;

const storedMtime = new Date(2026, 0, 1, 0, 0, 0);

const endRecordSignature = 0x06054b50;

const endRecordBytes = 22;

const commentLengthOffset = 20;

const longestComment = 0xffff;

const compress = promisify(brotliCompress);

export class CarriedUnreadable extends Error {}

export function carriedNameOf(file: string): string {
  return `${file.replace(/\.zip$/, '')}.${carriedExtension}`;
}

function withComment(archive: Uint8Array, comment: string): Uint8Array {
  const text = utf8(comment);
  const end = archive.byteLength - endRecordBytes;
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  if (end < 0 || view.getUint32(end, true) !== endRecordSignature || text.byteLength > longestComment) {
    throw new Error('the stored zip does not end in a record that can take a comment');
  }
  const named = new Uint8Array(archive.byteLength + text.byteLength);
  named.set(archive, 0);
  named.set(text, archive.byteLength);
  new DataView(named.buffer).setUint16(end + commentLengthOffset, text.byteLength, true);
  return named;
}

export function storedArchive(files: BurritoFiles): Uint8Array {
  const zippable: Zippable = {};
  for (const path of [...files.keys()].sort()) {
    const content = files.get(path);
    if (content !== undefined) {
      zippable[path] = content;
    }
  }
  return withComment(zipSync(zippable, { level: 0, mtime: storedMtime }), carryRecipe);
}

export function recipeOf(archive: Uint8Array): string | undefined {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const lowest = Math.max(0, archive.byteLength - endRecordBytes - longestComment);
  for (let at = archive.byteLength - endRecordBytes; at >= lowest; at -= 1) {
    if (view.getUint32(at, true) === endRecordSignature) {
      const length = view.getUint16(at + commentLengthOffset, true);
      const start = at + endRecordBytes;
      return length === 0 || start + length !== archive.byteLength
        ? undefined
        : new TextDecoder().decode(archive.subarray(start, start + length));
    }
  }
  return undefined;
}

export async function compressed(archive: Uint8Array): Promise<Uint8Array> {
  const carried = await compress(archive, {
    params: {
      [constants.BROTLI_PARAM_QUALITY]: brotliQuality,
      [constants.BROTLI_PARAM_LGWIN]: brotliWindow,
      [constants.BROTLI_PARAM_SIZE_HINT]: archive.byteLength,
    },
  });
  return new Uint8Array(carried.buffer, carried.byteOffset, carried.byteLength);
}

export function opened(carried: Uint8Array, limit: number = defaultArchiveLimits.bytes): Uint8Array {
  if (carried.byteLength === 0) {
    throw new CarriedUnreadable('the carried file is empty');
  }
  try {
    const archive = brotliDecompressSync(carried, { maxOutputLength: limit });
    return new Uint8Array(archive.buffer, archive.byteOffset, archive.byteLength);
  } catch (error) {
    throw new CarriedUnreadable(
      `the carried file does not decompress: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
