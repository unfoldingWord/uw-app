import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { readArchive } from '@lib/burrito/archive';
import type { BurritoFiles } from '@lib/burrito/files';
import { validate } from '@lib/burrito/validate';
import { packRows } from '@lib/packs/burrito';
import type { BundledArchive } from '@lib/ports';
import { builtImageArchive } from '@sim/bundled';
import { reencodedPictures, type Reencoding } from '@sim/pictures';
import { createWorld } from '@sim/world';
import { carriedNameOf, carryRecipe, compressed, opened, recipeOf, storedArchive } from './carry';
import { contentDifference, contentOf } from './content';
import type { BundledLock, LockedArchive } from './lock';
import { recipeText, reencodedProblem, sameRecipe } from './pictures';
import { allowlisted, serveImageSources, type ReadUrl } from './sources';

export type CarriedFile = {
  readonly file: string;
  readonly bytes: number;
  readonly placed: number;
  readonly kept: boolean;
  readonly ms: number;
};

export type FetchReport = {
  readonly written: readonly string[];
  readonly kept: readonly string[];
  readonly removed: readonly string[];
  readonly bytes: number;
  readonly placed: number;
  readonly archives: readonly CarriedFile[];
};

export class BundledUnverified extends Error {}

function carriedOf(archive: LockedArchive): BundledArchive {
  return {
    file: archive.file,
    pack: archive.pack,
    row: archive.row,
    publisher: archive.publisher,
    resource: archive.resource,
    language: archive.language,
    tag: archive.tag,
    commit: archive.commit,
    title: archive.title,
    subject: archive.subject,
    published: archive.published,
    bytes: archive.bytes,
  };
}

function carriedProblem(archive: LockedArchive, files: BurritoFiles): string | undefined {
  if (archive.reencoded === undefined) {
    return pinProblem(archive, files);
  }
  const problem = reencodedProblem({ content: archive.content, reencoded: archive.reencoded }, files);
  return problem === undefined
    ? undefined
    : `${archive.file} is not the Image Pack the lock pins, re-encoded: ${problem}`;
}

function pinProblem(archive: LockedArchive, files: BurritoFiles): string | undefined {
  const content = contentOf(files);
  if (typeof content === 'string') {
    return `${archive.file} pins nothing readable: ${content}`;
  }
  const difference = contentDifference(archive.content, content.pin);
  return difference === undefined
    ? undefined
    : `${archive.file} is not the content the lock pins: ${difference}; run npm run bundled:lock if the release changed`;
}

type Problem = (archive: LockedArchive, files: BurritoFiles) => string | undefined;

function verified(archive: LockedArchive, bytes: Uint8Array, problemOf: Problem): BurritoFiles {
  const read = readArchive(bytes);
  if (!read.ok) {
    throw new BundledUnverified(`${archive.file} is not a readable archive: ${read.rule} at ${read.path}`);
  }
  const problem = problemOf(archive, read.files);
  if (problem !== undefined) {
    throw new BundledUnverified(problem);
  }
  const report = validate(read.files, { rows: packRows });
  if (!report.ok) {
    throw new BundledUnverified(
      `${archive.file} fails the content contract: ${report.kind} ${report.rule} at ${report.path}`,
    );
  }
  if (report.row.id !== archive.row) {
    throw new BundledUnverified(
      `${archive.file} validates as ${report.row.id}, and the lock says ${archive.row}`,
    );
  }
  return read.files;
}

async function builtImages(archive: LockedArchive, read: ReadUrl): Promise<Uint8Array> {
  const world = createWorld();
  await serveImageSources(world, read, archive.url);
  const device = world.device('image-builder');
  await device.start();
  return builtImageArchive(device, { ...carriedOf(archive), row: 'images' });
}

async function placedOffline(lock: BundledLock, carried: ReadonlyMap<string, Uint8Array>): Promise<void> {
  const world = createWorld();
  const device = world.device('carrier', {
    bundled: { archives: lock.archives.map(carriedOf), bytes: carried },
  });
  await device.start();
  device.adapters.http.setOnline(false);
  const outcomes = await device.kernel.packs.placeBundled();
  const failed = outcomes.flatMap((outcome) => (outcome.ok ? [] : [`${outcome.pack ?? ''} ${outcome.code}`]));
  const partial = device.kernel.journal
    .read()
    .flatMap((entry) =>
      entry.type === 'PackResourceFailed' ? [`${entry.payload.resource} ${entry.payload.code}`] : [],
    );
  if (failed.length > 0 || partial.length > 0) {
    throw new BundledUnverified(
      `the carried packs do not install offline: ${[...failed, ...partial].join(', ')}`,
    );
  }
  if (lock.archives.some((archive) => archive.row === 'images')) {
    const story = await device.kernel.corpus.story(1, lock.language);
    if (!story?.frames.some((frame) => frame.image !== undefined)) {
      throw new BundledUnverified(`story 1 in ${lock.language} shows no picture from the carried Image Pack`);
    }
  }
}

function sameBytes(left: Uint8Array, right: Uint8Array): boolean {
  return left.byteLength === right.byteLength && Buffer.compare(left, right) === 0;
}

function keptOnDisk(path: string, archive: LockedArchive): Uint8Array | undefined {
  if (!existsSync(path)) {
    return undefined;
  }
  let stored: Uint8Array;
  try {
    stored = opened(readFileSync(path));
  } catch {
    return undefined;
  }
  if (recipeOf(stored) !== carryRecipe) {
    return undefined;
  }
  const read = readArchive(stored);
  return read.ok &&
    carriedProblem(archive, read.files) === undefined &&
    sameBytes(storedArchive(read.files), stored)
    ? stored
    : undefined;
}

async function storedFrom(
  archive: LockedArchive,
  read: ReadUrl,
  reencoding: Reencoding,
): Promise<Uint8Array> {
  const source = archive.built === 'images' ? await builtImages(archive, read) : await read(archive.url);
  const files = verified(archive, source, pinProblem);
  const stored = storedArchive(
    archive.reencoded === undefined ? files : await reencodedPictures(files, reencoding),
  );
  verified(archive, stored, carriedProblem);
  return stored;
}

type Prepared = {
  readonly archive: LockedArchive;
  readonly path: string;
  readonly stored: Uint8Array;
  readonly kept: boolean;
  readonly preparedMs: number;
};

async function prepared(
  archive: LockedArchive,
  read: ReadUrl,
  directory: string,
  reencoding: Reencoding,
): Promise<Prepared> {
  const started = Date.now();
  const path = join(directory, carriedNameOf(archive.file));
  const kept = keptOnDisk(path, archive);
  if (kept !== undefined) {
    verified(archive, kept, carriedProblem);
  }
  const stored = kept ?? (await storedFrom(archive, read, reencoding));
  return { archive, path, stored, kept: kept !== undefined, preparedMs: Date.now() - started };
}

async function written(item: Prepared): Promise<CarriedFile> {
  const { archive, path, stored } = item;
  const file = carriedNameOf(archive.file);
  if (item.kept) {
    return { file, bytes: statSync(path).size, placed: stored.byteLength, kept: true, ms: item.preparedMs };
  }
  const started = Date.now();
  const carried = await compressed(stored);
  const partial = `${path}.partial`;
  writeFileSync(partial, carried);
  renameSync(partial, path);
  if (!sameBytes(opened(readFileSync(path)), stored)) {
    throw new BundledUnverified(`${file} does not open to the archive it was compressed from`);
  }
  return {
    file,
    bytes: carried.byteLength,
    placed: stored.byteLength,
    kept: false,
    ms: item.preparedMs + Date.now() - started,
  };
}

export async function fetchBundled(
  lock: BundledLock,
  read: ReadUrl,
  directory: string,
  reencoding: Reencoding,
): Promise<FetchReport> {
  const guarded = allowlisted(read);
  for (const archive of lock.archives) {
    if (archive.reencoded !== undefined && !sameRecipe(archive.reencoded, reencoding.recipe)) {
      throw new BundledUnverified(
        `${archive.file}: the lock pins the picture recipe ${recipeText(archive.reencoded)} and this build encodes with ${recipeText(reencoding.recipe)}; run npm run bundled:lock`,
      );
    }
  }
  mkdirSync(directory, { recursive: true });
  const ready: Prepared[] = [];
  for (const archive of lock.archives) {
    ready.push(await prepared(archive, guarded, directory, reencoding));
  }
  const largestFirst = [...ready].sort((left, right) => right.stored.byteLength - left.stored.byteLength);
  const made = new Map<string, CarriedFile>();
  await Promise.all(
    largestFirst.map(async (item) => {
      made.set(item.archive.file, await written(item));
    }),
  );
  const archives = lock.archives.flatMap((archive) => made.get(archive.file) ?? []);
  await placedOffline(lock, new Map(ready.map((item) => [item.archive.file, item.stored])));
  const locked = new Set(archives.map((archive) => archive.file));
  const removed: string[] = [];
  for (const name of readdirSync(directory)) {
    if (!locked.has(name)) {
      rmSync(join(directory, name), { recursive: true, force: true });
      removed.push(name);
    }
  }
  return {
    written: archives.filter((archive) => !archive.kept).map((archive) => archive.file),
    kept: archives.filter((archive) => archive.kept).map((archive) => archive.file),
    removed,
    bytes: archives.reduce((sum, archive) => sum + archive.bytes, 0),
    placed: archives.reduce((sum, archive) => sum + archive.placed, 0),
    archives,
  };
}
