import { createHash } from 'node:crypto';
import { fromUtf8, md5Hex, metadataPath, utf8, type BurritoFiles } from '@lib/burrito/files';
import { mimeTypes } from '@lib/burrito/flavors';
import { isRecord, type BurritoMetadata, type IngredientEntry } from '@lib/burrito/metadata';
import { colourWebp } from './fixtures/media';

export type PictureRecipe = {
  readonly format: 'webp';
  readonly quality: number;
  readonly effort: number;
};

export type PictureSource = { readonly ingredients: number; readonly digest: string };

export type Reencoded = PictureRecipe & {
  readonly from: string;
  readonly encoder: string;
  readonly source: PictureSource;
};

export type Reencoding = {
  readonly recipe: PictureRecipe;
  readonly encoder: string;
  encode(picture: Uint8Array, recipe: PictureRecipe): Promise<Uint8Array>;
};

const reencodedDetail = 'reencoded';

const picturesAtOnce = 8;

const extensionOf: Readonly<Record<PictureRecipe['format'], string>> = { webp: 'webp' };

const mimeTypeOf: Readonly<Record<PictureRecipe['format'], string>> = { webp: mimeTypes.webp };

class PicturesUnreadable extends Error {}

function metadataOf(files: BurritoFiles): BurritoMetadata {
  const bytes = files.get(metadataPath);
  if (bytes === undefined) {
    throw new PicturesUnreadable('the Image Pack has no metadata.json');
  }
  return JSON.parse(fromUtf8(bytes)) as BurritoMetadata;
}

function pictureSourceOf(ingredients: Readonly<Record<string, IngredientEntry>>): PictureSource {
  const hash = createHash('sha256');
  const paths = Object.keys(ingredients).sort();
  for (const path of paths) {
    const entry = ingredients[path];
    if (entry !== undefined) {
      hash.update(`${path}\t${entry.checksum.md5}\t${entry.size}\n`);
    }
  }
  return { ingredients: paths.length, digest: hash.digest('hex') };
}

function reencodedPath(path: string, format: PictureRecipe['format']): string {
  return `${path.replace(/\.[^./]+$/, '')}.${extensionOf[format]}`;
}

export async function reencodedPictures(files: BurritoFiles, reencoding: Reencoding): Promise<BurritoFiles> {
  const metadata = metadataOf(files);
  const { recipe } = reencoding;
  const listed = Object.entries(metadata.ingredients);
  const pictures = listed.filter(([, entry]) => entry.mimeType === mimeTypes.jpeg);
  if (pictures.length === 0) {
    throw new PicturesUnreadable('the Image Pack lists no JPEG picture to re-encode');
  }
  const written = new Map<string, Uint8Array>();
  const entries = new Map<string, IngredientEntry>();
  const waiting = [...pictures];
  const worker = async (): Promise<void> => {
    for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) {
      const [path] = next;
      const source = files.get(path);
      if (source === undefined) {
        throw new PicturesUnreadable(`the Image Pack lists ${path} and does not hold it`);
      }
      const bytes = await reencoding.encode(source, recipe);
      const target = reencodedPath(path, recipe.format);
      if (written.has(target) || (target !== path && files.has(target))) {
        throw new PicturesUnreadable(`two pictures would be carried as ${target}`);
      }
      written.set(target, bytes);
      entries.set(target, {
        checksum: { md5: md5Hex(bytes) },
        mimeType: mimeTypeOf[recipe.format],
        size: bytes.byteLength,
      });
    }
  };
  await Promise.all(Array.from({ length: Math.min(picturesAtOnce, pictures.length) }, worker));
  const replaced = new Set(pictures.map(([path]) => path));
  for (const [path, entry] of listed) {
    const bytes = files.get(path);
    if (!replaced.has(path) && bytes !== undefined) {
      written.set(path, bytes);
      entries.set(path, entry);
    }
  }
  const detail: Reencoded = {
    from: mimeTypes.jpeg,
    ...recipe,
    encoder: reencoding.encoder,
    source: pictureSourceOf(metadata.ingredients),
  };
  const ingredients = Object.fromEntries(
    [...entries.entries()].sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)),
  );
  const rewritten: BurritoMetadata = {
    ...metadata,
    type: {
      flavorType: {
        ...metadata.type.flavorType,
        flavor: { ...metadata.type.flavorType.flavor, [reencodedDetail]: detail },
      },
    },
    ingredients,
  };
  written.set(metadataPath, utf8(`${JSON.stringify(rewritten, null, 2)}\n`));
  return written;
}

export function withoutReencodedDetail(files: BurritoFiles): BurritoFiles {
  const metadata = metadataOf(files);
  const flavor = Object.fromEntries(
    Object.entries(metadata.type.flavorType.flavor).filter(([detail]) => detail !== reencodedDetail),
  );
  const plain = { ...metadata, type: { flavorType: { ...metadata.type.flavorType, flavor } } };
  return new Map([...files.entries(), [metadataPath, utf8(`${JSON.stringify(plain, null, 2)}\n`)]]);
}

function numberAt(record: Record<string, unknown>, field: string): number | undefined {
  const value = record[field];
  return typeof value === 'number' && Number.isInteger(value) ? value : undefined;
}

export function reencodedOf(files: BurritoFiles): Reencoded | undefined {
  let metadata: BurritoMetadata;
  try {
    metadata = metadataOf(files);
  } catch {
    return undefined;
  }
  const flavor: unknown = isRecord(metadata.type) ? metadata.type.flavorType?.flavor : undefined;
  const detail = isRecord(flavor) ? flavor[reencodedDetail] : undefined;
  if (!isRecord(detail) || !isRecord(detail.source)) {
    return undefined;
  }
  const quality = numberAt(detail, 'quality');
  const effort = numberAt(detail, 'effort');
  const ingredients = numberAt(detail.source, 'ingredients');
  const { from, encoder, format } = detail;
  const { digest } = detail.source;
  if (
    format !== 'webp' ||
    quality === undefined ||
    effort === undefined ||
    ingredients === undefined ||
    typeof from !== 'string' ||
    typeof encoder !== 'string' ||
    typeof digest !== 'string'
  ) {
    return undefined;
  }
  return { from, format, quality, effort, encoder, source: { ingredients, digest } };
}

export const fixtureReencoding: Reencoding = {
  recipe: { format: 'webp', quality: 50, effort: 6 },
  encoder: 'the fixture encoder, one pixel coloured by the md5 of the source picture',
  encode: async (picture) => {
    const colour = md5Hex(picture);
    const channel = (at: number): number => Number.parseInt(colour.slice(at, at + 2), 16);
    return colourWebp(channel(0), channel(2), channel(4));
  },
};
