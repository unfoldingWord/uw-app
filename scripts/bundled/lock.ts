import { join } from 'node:path';
import { format, resolveConfig } from 'prettier';
import { packIdOf, packKindOf, resourceRows, type ResourceRow } from '@lib/domain/pack';
import { archiveUrlOf } from '@lib/domain/release';
import { readArchive } from '@lib/burrito/archive';
import { isAllowedUrl } from '@lib/network';
import type { BundledArchive } from '@lib/ports';
import type { BuiltBundle } from '@sim/bundled';
import type { PictureRecipe } from '@sim/pictures';
import { carriedNameOf, storedArchive } from './carry';
import {
  contentDifference,
  contentOf,
  parseContentPin,
  type ContentPin,
  type IngredientPin,
} from './content';

const repositoryRoot = join(import.meta.dirname, '..', '..');

export const lockPath = join(repositoryRoot, 'content', 'bundled.lock.json');

export const carriedDirectory = join(repositoryRoot, 'content', 'bundled');

export const platformModulePath = join(repositoryRoot, 'src', 'platform', 'bundled-archives.ts');

export const lockFormat = 'uw-bundled-lock';

export const lockVersion = 5;

export type LockedArchive = BundledArchive & {
  readonly url: string;
  readonly content: ContentPin;
  readonly built?: 'images';
  readonly reencoded?: PictureRecipe;
};

export type BundledLock = {
  readonly format: typeof lockFormat;
  readonly version: typeof lockVersion;
  readonly language: string;
  readonly resolved: string;
  readonly archives: readonly LockedArchive[];
};

export type LockRead = { ok: true; lock: BundledLock } | { ok: false; reason: string };

const archiveFile = /^[a-z0-9_]+\.zip$/;

export type IngredientLists = ReadonlyMap<string, readonly IngredientPin[]>;

function textField(record: Record<string, unknown>, field: string): string | undefined {
  const value = record[field];
  return typeof value === 'string' && value !== '' ? value : undefined;
}

function archiveProblem(archive: LockedArchive): string | undefined {
  if (!archiveFile.test(archive.file)) {
    return `${archive.file} is not a lowercase name an Android resource can carry`;
  }
  if (!Number.isInteger(archive.bytes) || archive.bytes <= 0) {
    return `${archive.file} has no size on the phone`;
  }
  if (!isAllowedUrl(archive.url) || archive.url !== archiveUrlOf(archive)) {
    return `${archive.file} names ${archive.url}, not the Door43 burrito archive of its release`;
  }
  const kind = packKindOf(archive.row, archive.language);
  if (packIdOf(kind, archive.language, archive.resource) !== archive.pack) {
    return `${archive.file} is a ${archive.row} burrito, which does not belong in ${archive.pack}`;
  }
  if ((archive.row === 'images') !== (archive.built === 'images')) {
    return `${archive.file}: only the Image Pack is built from its release`;
  }
  if ((archive.row === 'images') !== (archive.reencoded !== undefined)) {
    return `${archive.file}: the Image Pack, and only it, pins the recipe its pictures are re-encoded by`;
  }
  return undefined;
}

const highestQuality = 100;

const highestEffort = 6;

function recipeOf(value: unknown): PictureRecipe | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const { format, quality, effort } = value as Record<string, unknown>;
  return format === 'webp' &&
    typeof quality === 'number' &&
    Number.isInteger(quality) &&
    quality >= 1 &&
    quality <= highestQuality &&
    typeof effort === 'number' &&
    Number.isInteger(effort) &&
    effort >= 0 &&
    effort <= highestEffort
    ? { format, quality, effort }
    : undefined;
}

function archiveOf(value: unknown): LockedArchive | string {
  if (typeof value !== 'object' || value === null) {
    return 'an archive is not an object';
  }
  const record = value as Record<string, unknown>;
  const fields = [
    'file',
    'pack',
    'publisher',
    'resource',
    'language',
    'tag',
    'commit',
    'title',
    'subject',
    'published',
    'url',
  ] as const;
  const read: Partial<Record<(typeof fields)[number], string>> = {};
  for (const field of fields) {
    const text = textField(record, field);
    if (text === undefined) {
      return `an archive has no ${field}`;
    }
    read[field] = text;
  }
  const row = resourceRows.find((item): item is ResourceRow => item === record.row);
  if (row === undefined || typeof record.bytes !== 'number') {
    return `${read.file ?? 'an archive'} has no resource row or size`;
  }
  const content = parseContentPin(record.content);
  if (content === undefined) {
    return `${read.file ?? 'an archive'} pins no primary revision, upstream revisions, ingredients digest and metadata digests`;
  }
  const reencoded = recipeOf(record.reencoded);
  if (record.reencoded !== undefined && reencoded === undefined) {
    return `${read.file ?? 'an archive'} pins a picture recipe that is not webp with a quality and an effort`;
  }
  const archive: LockedArchive = {
    file: read.file ?? '',
    pack: read.pack ?? '',
    row,
    publisher: read.publisher ?? '',
    resource: read.resource ?? '',
    language: read.language ?? '',
    tag: read.tag ?? '',
    commit: read.commit ?? '',
    title: read.title ?? '',
    subject: read.subject ?? '',
    published: read.published ?? '',
    bytes: record.bytes,
    url: read.url ?? '',
    content,
    ...(record.built === 'images' ? { built: 'images' as const } : {}),
    ...(reencoded === undefined ? {} : { reencoded }),
  };
  return archiveProblem(archive) ?? archive;
}

export function parseLock(text: string): LockRead {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'the lock file is not JSON' };
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, reason: 'the lock file is not an object' };
  }
  const record = parsed as Record<string, unknown>;
  if (record.format !== lockFormat || record.version !== lockVersion) {
    return {
      ok: false,
      reason: `the lock file is not ${lockFormat} version ${lockVersion}; run npm run bundled:lock`,
    };
  }
  const language = textField(record, 'language');
  const resolved = textField(record, 'resolved');
  if (language === undefined || resolved === undefined || !Array.isArray(record.archives)) {
    return { ok: false, reason: 'the lock file names no language, date or archives' };
  }
  const archives: LockedArchive[] = [];
  for (const item of record.archives as unknown[]) {
    const archive = archiveOf(item);
    if (typeof archive === 'string') {
      return { ok: false, reason: archive };
    }
    archives.push(archive);
  }
  if (archives.length === 0) {
    return { ok: false, reason: 'the lock file pins no archives, and the app never ships without content' };
  }
  if (new Set(archives.map((archive) => archive.file)).size !== archives.length) {
    return { ok: false, reason: 'two archives share a file name' };
  }
  return { ok: true, lock: { format: lockFormat, version: lockVersion, language, resolved, archives } };
}

export function ingredientsIn(bytes: Uint8Array): readonly IngredientPin[] | undefined {
  const read = readArchive(bytes);
  const content = read.ok ? contentOf(read.files) : undefined;
  return typeof content === 'object' ? content.ingredients : undefined;
}

export function lockOf(
  bundle: BuiltBundle,
  language: string,
  resolved: string,
  recipe: PictureRecipe,
  seen?: Map<string, readonly IngredientPin[]>,
): BundledLock {
  return {
    format: lockFormat,
    version: lockVersion,
    language,
    resolved,
    archives: bundle.archives.map((archive) => {
      const bytes = bundle.bytes.get(archive.file);
      const url = bundle.urls.get(archive.file);
      if (bytes === undefined || url === undefined) {
        throw new Error(`the bundle has no bytes or address for ${archive.file}`);
      }
      const read = readArchive(bytes);
      if (!read.ok) {
        throw new Error(`${archive.file}: the archive is unreadable: ${read.rule}`);
      }
      const content = contentOf(read.files);
      if (typeof content === 'string') {
        throw new Error(`${archive.file}: ${content}`);
      }
      seen?.set(archive.file, content.ingredients);
      return {
        ...archive,
        bytes: storedArchive(read.files).byteLength,
        url,
        content: content.pin,
        ...(archive.row === 'images' ? { built: 'images' as const, reencoded: recipe } : {}),
      };
    }),
  };
}

function pinnedPart(archive: LockedArchive): string {
  return JSON.stringify({ ...archive, bytes: 0 });
}

export function samePin(committed: LockedArchive, fresh: LockedArchive): boolean {
  return pinnedPart(committed) === pinnedPart(fresh);
}

export function samePins(committed: BundledLock, fresh: BundledLock): boolean {
  return (
    committed.language === fresh.language &&
    committed.archives.length === fresh.archives.length &&
    committed.archives.every((archive, index) => {
      const other = fresh.archives[index];
      return other !== undefined && samePin(archive, other);
    })
  );
}

function releaseOf(archive: LockedArchive): string {
  return `${archive.publisher}/${archive.resource} ${archive.tag} ${archive.commit.slice(0, 7)}`;
}

export function driftOf(
  committed: BundledLock | undefined,
  fresh: BundledLock,
  detail: { readonly locked?: IngredientLists; readonly found?: IngredientLists } = {},
): string[] {
  if (committed === undefined) {
    return fresh.archives.map((archive) => `${archive.file}: newly pinned`);
  }
  const before = new Map(committed.archives.map((archive) => [archive.file, archive]));
  const after = new Map(fresh.archives.map((archive) => [archive.file, archive]));
  const drift: string[] = [];
  for (const archive of fresh.archives) {
    const locked = before.get(archive.file);
    if (locked === undefined) {
      drift.push(`${archive.file}: newly pinned, ${releaseOf(archive)}`);
    } else if (!samePin(locked, archive)) {
      const release =
        releaseOf(locked) === releaseOf(archive)
          ? ''
          : `${releaseOf(archive)}, pinned ${releaseOf(locked)}; `;
      const content =
        contentDifference(locked.content, archive.content, {
          locked: detail.locked?.get(archive.file),
          found: detail.found?.get(archive.file),
        }) ??
        (JSON.stringify(locked.reencoded) === JSON.stringify(archive.reencoded)
          ? 'its catalog entry differs'
          : 'its pictures are re-encoded by another recipe');
      drift.push(`${archive.file}: ${release}${content}`);
    }
  }
  for (const archive of committed.archives) {
    if (!after.has(archive.file)) {
      drift.push(`${archive.file}: no longer pinned`);
    }
  }
  return drift;
}

export function dayOf(moment: Date): string {
  return moment.toISOString().slice(0, 10);
}

function identifierOf(file: string): string {
  const words = file.replace(/\.zip$/, '').split('_');
  return `${words.map((word, index) => (index === 0 ? word : `${word.charAt(0).toUpperCase()}${word.slice(1)}`)).join('')}Archive`;
}

function carriedEntry(archive: LockedArchive): string {
  const fields: readonly (keyof BundledArchive)[] = [
    'file',
    'pack',
    'row',
    'publisher',
    'resource',
    'language',
    'tag',
    'commit',
    'title',
    'subject',
    'published',
    'bytes',
  ];
  const lines = fields.map((field) => `${field}: ${JSON.stringify(archive[field])},`);
  return `{ ${lines.join(' ')} asset: ${identifierOf(archive.file)} },`;
}

async function formatted(source: string, path: string): Promise<string> {
  const config = (await resolveConfig(path)) ?? {};
  return format(source, { ...config, filepath: path });
}

export async function platformModule(lock: BundledLock): Promise<string> {
  const imports = lock.archives.map(
    (archive) =>
      `import ${identifierOf(archive.file)} from '@content/bundled/${carriedNameOf(archive.file)}';`,
  );
  const source = [
    ...imports,
    "import type { CarriedArchive } from './carried';",
    '',
    `export const carriedArchives: readonly CarriedArchive[] = [${lock.archives.map(carriedEntry).join(' ')}];`,
    '',
  ].join('\n');
  return formatted(source, platformModulePath);
}

export async function lockText(lock: BundledLock): Promise<string> {
  return formatted(`${JSON.stringify(lock, null, 2)}\n`, lockPath);
}
