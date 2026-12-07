import { createHash } from 'node:crypto';
import { fromUtf8, metadataPath, type BurritoFiles } from '@lib/burrito/files';
import { doorAuthority, isRecord } from '@lib/burrito/metadata';

export type RepositoryPin = { readonly repository: string; readonly revision: string };

export type MetadataPin = Readonly<Record<string, string>>;

export type ContentPin = {
  readonly primary: RepositoryPin;
  readonly upstream: readonly RepositoryPin[];
  readonly ingredients: number;
  readonly digest: string;
  readonly metadata: MetadataPin;
};

const volatileMetaFields: readonly string[] = ['generator', 'dateCreated'];

export type IngredientPin = { readonly path: string; readonly md5: string; readonly size: number };

export type ContentRead = { readonly pin: ContentPin; readonly ingredients: readonly IngredientPin[] };

const revisionShape = /^[0-9a-f]{7,64}$/;

const digestShape = /^[0-9a-f]{64}$/;

function pinsOf(authority: unknown): RepositoryPin[] {
  if (!isRecord(authority)) {
    return [];
  }
  return Object.entries(authority).flatMap(([repository, value]) =>
    isRecord(value) && typeof value.revision === 'string' ? [{ repository, revision: value.revision }] : [],
  );
}

function byRepository(a: RepositoryPin, b: RepositoryPin): number {
  return a.repository < b.repository ? -1 : a.repository > b.repository ? 1 : 0;
}

function ingredientsOf(entries: unknown): IngredientPin[] | string {
  if (!isRecord(entries)) {
    return 'metadata.json lists no ingredients';
  }
  const found: IngredientPin[] = [];
  for (const [path, entry] of Object.entries(entries)) {
    const checksum = isRecord(entry) && isRecord(entry.checksum) ? entry.checksum.md5 : undefined;
    const size = isRecord(entry) ? entry.size : undefined;
    if (typeof checksum !== 'string' || typeof size !== 'number') {
      return `ingredient ${path} has no md5 or size`;
    }
    found.push({ path, md5: checksum, size });
  }
  return found.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

function ingredientsDigest(ingredients: readonly IngredientPin[]): string {
  const hash = createHash('sha256');
  for (const ingredient of ingredients) {
    hash.update(`${ingredient.path}\t${ingredient.md5}\t${ingredient.size}\n`);
  }
  return hash.digest('hex');
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical(value[key])]),
    );
  }
  return value;
}

function sectionDigest(section: string, value: unknown): string {
  const kept =
    section === 'meta' && isRecord(value)
      ? Object.fromEntries(Object.entries(value).filter(([field]) => !volatileMetaFields.includes(field)))
      : value;
  return createHash('sha256')
    .update(JSON.stringify(canonical(kept)))
    .digest('hex');
}

function metadataPinOf(metadata: Record<string, unknown>): MetadataPin {
  return Object.fromEntries(
    Object.keys(metadata)
      .sort()
      .map((section) => [section, sectionDigest(section, metadata[section])]),
  );
}

export function contentOf(files: BurritoFiles): ContentRead | string {
  const bytes = files.get(metadataPath);
  if (bytes === undefined) {
    return 'the archive has no metadata.json';
  }
  let metadata: unknown;
  try {
    metadata = JSON.parse(fromUtf8(bytes));
  } catch {
    return 'metadata.json is not JSON';
  }
  if (!isRecord(metadata)) {
    return 'metadata.json is not an object';
  }
  const identification = metadata.identification;
  const primary = isRecord(identification) && isRecord(identification.primary) ? identification.primary : {};
  const [first, ...others] = pinsOf(primary[doorAuthority]);
  if (first === undefined || others.length > 0) {
    return 'metadata.json names no single primary Door43 repository and revision';
  }
  const upstreamList =
    isRecord(identification) && isRecord(identification.upstream)
      ? identification.upstream[doorAuthority]
      : undefined;
  const upstream = (Array.isArray(upstreamList) ? upstreamList : []).flatMap(pinsOf).sort(byRepository);
  const ingredients = ingredientsOf(metadata.ingredients);
  if (typeof ingredients === 'string') {
    return ingredients;
  }
  return {
    pin: {
      primary: first,
      upstream,
      ingredients: ingredients.length,
      digest: ingredientsDigest(ingredients),
      metadata: metadataPinOf(metadata),
    },
    ingredients,
  };
}

function repositoryPinOf(value: unknown): RepositoryPin | undefined {
  if (!isRecord(value) || typeof value.repository !== 'string' || typeof value.revision !== 'string') {
    return undefined;
  }
  return revisionShape.test(value.revision) && value.repository.includes('/')
    ? { repository: value.repository, revision: value.revision }
    : undefined;
}

function parseMetadataPin(value: unknown): MetadataPin | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const sections = Object.entries(value);
  return sections.length > 0 &&
    sections.every(([, digest]) => typeof digest === 'string' && digestShape.test(digest))
    ? Object.fromEntries(sections.map(([section, digest]) => [section, String(digest)]))
    : undefined;
}

export function parseContentPin(value: unknown): ContentPin | undefined {
  if (!isRecord(value) || !Array.isArray(value.upstream)) {
    return undefined;
  }
  const metadata = parseMetadataPin(value.metadata);
  const primary = repositoryPinOf(value.primary);
  const upstream = (value.upstream as unknown[]).map(repositoryPinOf);
  const { ingredients, digest } = value;
  if (
    primary === undefined ||
    metadata === undefined ||
    upstream.some((pin) => pin === undefined) ||
    typeof ingredients !== 'number' ||
    !Number.isInteger(ingredients) ||
    ingredients <= 0 ||
    typeof digest !== 'string' ||
    !digestShape.test(digest)
  ) {
    return undefined;
  }
  return {
    primary,
    upstream: upstream.flatMap((pin) => (pin ? [pin] : [])),
    ingredients,
    digest,
    metadata,
  };
}

function pinText(pins: readonly RepositoryPin[]): string {
  return pins.length === 0
    ? 'none'
    : pins.map((pin) => `${pin.repository} ${pin.revision.slice(0, 7)}`).join(', ');
}

function changedPaths(
  locked: readonly IngredientPin[] | undefined,
  found: readonly IngredientPin[] | undefined,
): string | undefined {
  if (locked === undefined || found === undefined) {
    return undefined;
  }
  const before = new Map(locked.map((item) => [item.path, `${item.md5} ${item.size}`]));
  const after = new Map(found.map((item) => [item.path, `${item.md5} ${item.size}`]));
  const paths = [...new Set([...before.keys(), ...after.keys()])]
    .filter((path) => before.get(path) !== after.get(path))
    .sort();
  const shown = paths.slice(0, 5).join(', ');
  return paths.length === 0 ? undefined : paths.length > 5 ? `${shown} and ${paths.length - 5} more` : shown;
}

function changedSections(locked: MetadataPin, found: MetadataPin): string[] {
  return [...new Set([...Object.keys(locked), ...Object.keys(found)])]
    .filter((section) => locked[section] !== found[section])
    .sort();
}

export function contentDifference(
  locked: ContentPin,
  found: ContentPin,
  detail?: { readonly locked?: readonly IngredientPin[]; readonly found?: readonly IngredientPin[] },
): string | undefined {
  const differences: string[] = [];
  if (
    locked.primary.repository !== found.primary.repository ||
    locked.primary.revision !== found.primary.revision
  ) {
    differences.push(`primary ${pinText([found.primary])}, pinned ${pinText([locked.primary])}`);
  }
  if (JSON.stringify(locked.upstream) !== JSON.stringify(found.upstream)) {
    differences.push(`upstream ${pinText(found.upstream)}, pinned ${pinText(locked.upstream)}`);
  }
  if (locked.ingredients !== found.ingredients) {
    differences.push(`${found.ingredients} ingredients, pinned ${locked.ingredients}`);
  }
  if (locked.digest !== found.digest) {
    const paths = changedPaths(detail?.locked, detail?.found);
    differences.push(
      paths === undefined
        ? 'the ingredients digest (path, md5 and size of every ingredient) differs'
        : `the ingredients digest differs at ${paths}`,
    );
  }
  const sections = changedSections(locked.metadata, found.metadata);
  if (sections.length > 0) {
    differences.push(
      `metadata.json differs in ${sections.join(', ')} (beyond meta.${volatileMetaFields.join(' and meta.')})`,
    );
  }
  return differences.length === 0 ? undefined : differences.join('; ');
}
