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
import { createWorld } from '@sim/world';
import { carriedNameOf, carryRecipe, compressed, opened, recipeOf, storedArchive } from './carry';
import { contentDifference, contentOf } from './content';
import type { BundledLock, LockedArchive } from './lock';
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

const parallelArchives = 4;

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

function verified(archive: LockedArchive, bytes: Uint8Array): BurritoFiles {
  const read = readArchive(bytes);
  if (!read.ok) {
    throw new BundledUnverified(`${archive.file} is not a readable archive: ${read.rule} at ${read.path}`);
  }
  const problem = pinProblem(archive, read.files);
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
    pinProblem(archive, read.files) === undefined &&
    sameBytes(storedArchive(read.files), stored)
    ? stored
    : undefined;
}

async function carriedFrom(archive: LockedArchive, read: ReadUrl): Promise<Uint8Array> {
  const source = archive.built === 'images' ? await builtImages(archive, read) : await read(archive.url);
  const stored = storedArchive(verified(archive, source));
  verified(archive, stored);
  const carried = await compressed(stored);
  if (!sameBytes(opened(carried), stored)) {
    throw new BundledUnverified(`${archive.file} does not open to the archive it was compressed from`);
  }
  return carried;
}

async function carry(
  archive: LockedArchive,
  read: ReadUrl,
  directory: string,
): Promise<{ carried: CarriedFile; stored: Uint8Array }> {
  const started = Date.now();
  const name = carriedNameOf(archive.file);
  const path = join(directory, name);
  const kept = keptOnDisk(path, archive);
  if (kept !== undefined) {
    verified(archive, kept);
    return {
      carried: {
        file: name,
        bytes: statSync(path).size,
        placed: kept.byteLength,
        kept: true,
        ms: Date.now() - started,
      },
      stored: kept,
    };
  }
  const carried = await carriedFrom(archive, read);
  const partial = `${path}.partial`;
  writeFileSync(partial, carried);
  renameSync(partial, path);
  const stored = opened(readFileSync(path));
  verified(archive, stored);
  return {
    carried: {
      file: name,
      bytes: carried.byteLength,
      placed: stored.byteLength,
      kept: false,
      ms: Date.now() - started,
    },
    stored,
  };
}

export async function fetchBundled(
  lock: BundledLock,
  read: ReadUrl,
  directory: string,
): Promise<FetchReport> {
  const guarded = allowlisted(read);
  mkdirSync(directory, { recursive: true });
  const largestFirst = [...lock.archives].sort((left, right) => right.bytes - left.bytes);
  const done = new Map<string, { carried: CarriedFile; stored: Uint8Array }>();
  const worker = async (): Promise<void> => {
    for (let archive = largestFirst.shift(); archive !== undefined; archive = largestFirst.shift()) {
      done.set(archive.file, await carry(archive, guarded, directory));
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallelArchives, lock.archives.length) }, worker));
  const archives = lock.archives.flatMap((archive) => {
    const result = done.get(archive.file);
    return result === undefined ? [] : [result.carried];
  });
  await placedOffline(lock, new Map([...done.entries()].map(([file, result]) => [file, result.stored])));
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
