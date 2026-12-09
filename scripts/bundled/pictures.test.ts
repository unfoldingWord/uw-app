import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { buildBurrito } from '@lib/burrito/build';
import { mimeTypes, unpinnedFlavors } from '@lib/burrito/flavors';
import { validate } from '@lib/burrito/validate';
import { packRows } from '@lib/packs/burrito';
import { colourWebp } from '@sim/fixtures/media';
import { reencodedOf, reencodedPictures } from '@sim/pictures';
import { contentOf } from './content';
import { pictureRecipe, sharpReencoding } from './pictures';

const width = 640;
const height = 360;

async function storyPicture(seed: number): Promise<Uint8Array> {
  const pixels = Buffer.alloc(width * height * 3);
  for (let at = 0; at < pixels.length; at += 3) {
    const x = (at / 3) % width;
    const y = Math.floor(at / 3 / width);
    pixels[at] = (x * seed) % 256;
    pixels[at + 1] = (y * 3 + seed) % 256;
    pixels[at + 2] = ((x + y) * 2) % 256;
  }
  return sharp(pixels, { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 90 })
    .toBuffer();
}

function isWebp(bytes: Uint8Array): boolean {
  const text = (from: number): string => String.fromCharCode(...bytes.subarray(from, from + 4));
  return text(0) === 'RIFF' && text(8) === 'WEBP';
}

describe('the picture encoder a build uses', () => {
  it('pins WebP at quality 50, effort 6, the smallest form every supported phone decodes', () => {
    expect(pictureRecipe).toEqual({ format: 'webp', quality: 50, effort: 6 });
    expect(sharpReencoding().recipe).toEqual(pictureRecipe);
    expect(sharpReencoding().encoder).toMatch(/^sharp \d+\.\d+\.\d+, libwebp \d+\.\d+\.\d+$/);
  });

  it('re-encodes a JPEG picture as a smaller WebP of the same size in pixels, the same way twice', async () => {
    const source = await storyPicture(7);
    const { encode, recipe } = sharpReencoding();
    const encoded = await encode(source, recipe);
    expect(isWebp(encoded)).toBe(true);
    expect(encoded.byteLength).toBeLessThan(source.byteLength);
    const read = await sharp(encoded).metadata();
    expect([read.format, read.width, read.height]).toEqual(['webp', width, height]);
    expect(await encode(source, recipe)).toEqual(encoded);
    const finer = await encode(source, { ...recipe, quality: 90 });
    expect(finer.byteLength).toBeGreaterThan(encoded.byteLength);
  });

  it('refuses bytes that are not a picture', async () => {
    const { encode, recipe } = sharpReencoding();
    await expect(encode(new TextEncoder().encode('not a picture'), recipe)).rejects.toThrow();
  });

  it('turns a JPEG Image Pack into a WebP one that passes the contract and names its source', async () => {
    const pictures = await Promise.all([3, 5].map((seed) => storyPicture(seed)));
    const built = buildBurrito({
      publisher: 'unfoldingWord',
      resource: 'en_obs',
      commit: 'a'.repeat(40),
      dateCreated: '2023-03-03T22:23:30Z',
      generator: { softwareName: 'unfoldingWord app', softwareVersion: '1' },
      language: { tag: 'zxx', name: { en: 'No linguistic content' } },
      name: { en: 'unfoldingWord® Open Bible Stories' },
      abbreviation: { en: 'obs-images' },
      ...unpinnedFlavors.images,
      licence: { statement: 'Copyright © unfoldingWord', text: 'CC BY-SA 4.0' },
      ingredients: pictures.map((bytes, index) => ({
        path: `images/obs-en-01-0${index + 1}.jpg`,
        bytes,
        mimeType: mimeTypes.jpeg,
      })),
    });
    const source = contentOf(built);
    const carried = await reencodedPictures(built, sharpReencoding());
    expect([...carried.keys()].sort()).toEqual([
      'ingredients/LICENSE.md',
      'ingredients/images/obs-en-01-01.webp',
      'ingredients/images/obs-en-01-02.webp',
      'metadata.json',
    ]);
    const report = validate(carried, { rows: packRows });
    expect(report.ok && report.row.id).toBe('images');
    expect(carried.get('ingredients/LICENSE.md')).toEqual(built.get('ingredients/LICENSE.md'));
    expect(isWebp(carried.get('ingredients/images/obs-en-01-01.webp') ?? new Uint8Array())).toBe(true);
    expect(typeof source === 'object' && reencodedOf(carried)).toEqual({
      from: 'image/jpeg',
      ...pictureRecipe,
      encoder: sharpReencoding().encoder,
      source:
        typeof source === 'object'
          ? { ingredients: source.pin.ingredients, digest: source.pin.digest }
          : undefined,
    });
    const after = contentOf(carried);
    expect(typeof after === 'object' && typeof source === 'object' && after.pin.primary).toEqual(
      typeof source === 'object' && source.pin.primary,
    );
    expect(reencodedOf(built)).toBeUndefined();
  });

  it('decodes the one-pixel WebP the fixtures stand in with', async () => {
    const read = await sharp(colourWebp(200, 100, 50))
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect([read.info.width, read.info.height, [...read.data]]).toEqual([1, 1, [200, 100, 50]]);
  });
});
