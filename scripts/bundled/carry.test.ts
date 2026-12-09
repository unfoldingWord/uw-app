import { describe, expect, it } from 'vitest';
import { readArchive } from '@lib/burrito/archive';
import { metadataPath, type BurritoFiles } from '@lib/burrito/files';
import { validate } from '@lib/burrito/validate';
import { packRows } from '@lib/packs/burrito';
import { fixtureBundle } from '@sim/bundled';
import {
  CarriedUnreadable,
  carriedNameOf,
  carryRecipe,
  compressed,
  opened,
  recipeOf,
  storedArchive,
} from './carry';
import { contentOf } from './content';

const endRecordBytes = 22;
const centralEntry = [0x50, 0x4b, 0x01, 0x02];
const methodOffset = 10;
const nameLengthOffset = 28;
const extraLengthOffset = 30;
const commentLengthOffset = 32;
const centralEntryBytes = 46;

async function fixtureFiles(): Promise<Map<string, BurritoFiles>> {
  const bundle = await fixtureBundle('qaa');
  const found = new Map<string, BurritoFiles>();
  for (const [file, bytes] of bundle.bytes) {
    const read = readArchive(bytes);
    if (!read.ok) {
      throw new Error(`${file} is unreadable: ${read.rule}`);
    }
    found.set(file, read.files);
  }
  return found;
}

function methodsOf(archive: Uint8Array): number[] {
  const methods: number[] = [];
  let at = archive.findIndex((_, index) =>
    centralEntry.every((byte, step) => archive[index + step] === byte),
  );
  while (at >= 0 && centralEntry.every((byte, step) => archive[at + step] === byte)) {
    const view = new DataView(archive.buffer, archive.byteOffset + at, centralEntryBytes);
    methods.push(view.getUint16(methodOffset, true));
    at +=
      centralEntryBytes +
      view.getUint16(nameLengthOffset, true) +
      view.getUint16(extraLengthOffset, true) +
      view.getUint16(commentLengthOffset, true);
  }
  return methods;
}

function pinOf(files: BurritoFiles): unknown {
  const content = contentOf(files);
  if (typeof content === 'string') {
    throw new Error(content);
  }
  return content.pin;
}

describe('a carried archive', () => {
  it('names the file a build carries after the archive it opens to', () => {
    expect(carriedNameOf('en_ult.zip')).toBe('en_ult.br');
    expect(carriedNameOf('obs_images.zip')).toBe('obs_images.br');
  });

  it('opens to a stored zip whose content matches the pins and passes the content contract', async () => {
    for (const [file, files] of await fixtureFiles()) {
      const stored = storedArchive(files);
      const carried = await compressed(stored);
      const back = opened(carried);
      expect(back, file).toEqual(stored);
      const read = readArchive(back);
      expect(read.ok, file).toBe(true);
      if (!read.ok) {
        continue;
      }
      expect(read.root, file).toBe('');
      expect(read.discarded, file).toEqual([]);
      expect([...read.files.keys()], file).toEqual([...files.keys()].sort());
      expect(pinOf(read.files), file).toEqual(pinOf(files));
      expect(validate(read.files, { rows: packRows }).ok, file).toBe(true);
    }
  });

  it('stores every entry uncompressed and names its recipe, so one compression does the work', async () => {
    const files = (await fixtureFiles()).get('qaa_ult.zip');
    expect(files).toBeDefined();
    const stored = storedArchive(files ?? new Map());
    const methods = methodsOf(stored);
    expect(methods).toHaveLength(files?.size ?? 0);
    expect(new Set(methods)).toEqual(new Set([0]));
    expect(recipeOf(stored)).toBe(carryRecipe);
    expect(carryRecipe).toMatch(/stored zip.*brotli quality \d+ window \d+/);
    const carried = await compressed(stored);
    expect(carried.byteLength).toBeLessThan(stored.byteLength / 2);
  });

  it('is the same bytes for the same content, whatever order the content arrived in', async () => {
    const files = (await fixtureFiles()).get('qaa_tn.zip');
    expect(files).toBeDefined();
    const forward = new Map(files ?? []);
    const backward = new Map([...forward.entries()].reverse());
    const first = storedArchive(forward);
    expect(storedArchive(backward)).toEqual(first);
    expect(await compressed(first)).toEqual(await compressed(storedArchive(backward)));
  });

  it('refuses a carried file that is truncated, empty, not Brotli or larger than its limit', async () => {
    const files = (await fixtureFiles()).get('qaa_ult.zip');
    const stored = storedArchive(files ?? new Map());
    const carried = await compressed(stored);
    for (const [name, bytes] of [
      ['cut in half', carried.slice(0, Math.floor(carried.byteLength / 2))],
      ['one byte short', carried.slice(0, carried.byteLength - 1)],
      ['empty', new Uint8Array()],
      ['a stored zip', stored],
    ] as const) {
      expect(() => opened(bytes), name).toThrow(CarriedUnreadable);
    }
    expect(() => opened(carried, stored.byteLength - 1)).toThrow(CarriedUnreadable);
    expect(opened(carried, stored.byteLength)).toEqual(stored);
  });

  it('has no recipe when the zip was not written for carrying', async () => {
    const bundle = await fixtureBundle('qaa');
    const catalogArchive = bundle.bytes.get('qaa_ult.zip');
    expect(catalogArchive).toBeDefined();
    expect(recipeOf(catalogArchive ?? new Uint8Array())).toBeUndefined();
    expect(recipeOf(new Uint8Array(endRecordBytes - 1))).toBeUndefined();
    expect((await fixtureFiles()).get('qaa_ult.zip')?.has(metadataPath)).toBe(true);
  });
});
