import sharp from 'sharp';
import { fromUtf8, ingredientsDirectory, metadataPath, type BurritoFiles } from '@lib/burrito/files';
import { mimeTypes, storyImagesDirectory } from '@lib/burrito/flavors';
import { isRecord } from '@lib/burrito/metadata';
import { reencodedOf, withoutReencodedDetail, type PictureRecipe, type Reencoding } from '@sim/pictures';
import { contentDifference, contentOf, type ContentPin } from './content';

export const pictureRecipe: PictureRecipe = { format: 'webp', quality: 50, effort: 6 };

export function sharpReencoding(recipe: PictureRecipe = pictureRecipe): Reencoding {
  return {
    recipe,
    encoder: `sharp ${sharp.versions.sharp}, libwebp ${sharp.versions.webp}`,
    encode: async (picture, { quality, effort }) => {
      const encoded = await sharp(picture).webp({ quality, effort }).toBuffer();
      return new Uint8Array(encoded.buffer, encoded.byteOffset, encoded.byteLength);
    },
  };
}

export function sameRecipe(left: PictureRecipe, right: PictureRecipe): boolean {
  return left.format === right.format && left.quality === right.quality && left.effort === right.effort;
}

export function recipeText(recipe: PictureRecipe): string {
  return `${recipe.format} quality ${recipe.quality} effort ${recipe.effort}`;
}

function pictureTypes(files: BurritoFiles): string[] {
  const picturesDirectory = `${ingredientsDirectory}${storyImagesDirectory}`;
  const bytes = files.get(metadataPath);
  const metadata: unknown = bytes === undefined ? undefined : JSON.parse(fromUtf8(bytes));
  const ingredients = isRecord(metadata) && isRecord(metadata.ingredients) ? metadata.ingredients : {};
  return Object.entries(ingredients).flatMap(([path, entry]) =>
    path.startsWith(picturesDirectory) ? [isRecord(entry) ? String(entry.mimeType) : ''] : [],
  );
}

export function reencodedProblem(
  locked: { readonly content: ContentPin; readonly reencoded: PictureRecipe },
  files: BurritoFiles,
): string | undefined {
  const detail = reencodedOf(files);
  if (detail === undefined) {
    return 'it does not say its pictures are re-encoded';
  }
  if (detail.from !== mimeTypes.jpeg) {
    return `it says its pictures were made from ${detail.from}, not ${mimeTypes.jpeg}`;
  }
  if (!sameRecipe(detail, locked.reencoded)) {
    return `its pictures were made by the recipe ${recipeText(detail)}, and the lock pins ${recipeText(locked.reencoded)}`;
  }
  if (
    detail.source.ingredients !== locked.content.ingredients ||
    detail.source.digest !== locked.content.digest
  ) {
    return 'it names other source pictures than the lock pins (ingredients digest)';
  }
  const types = pictureTypes(files);
  if (types.length === 0 || types.some((type) => type !== mimeTypes.webp)) {
    return `it carries a picture that is not ${mimeTypes.webp}`;
  }
  const content = contentOf(withoutReencodedDetail(files));
  if (typeof content === 'string') {
    return content;
  }
  return contentDifference(
    {
      ...locked.content,
      digest: content.pin.digest,
      metadata: { ...locked.content.metadata, ingredients: content.pin.metadata.ingredients ?? '' },
    },
    content.pin,
  );
}
