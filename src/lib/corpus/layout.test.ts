import { describe, expect, it } from 'vitest';
import type { ListedIngredient } from '../burrito/flavors';
import { imageKeys, imageStemKeys, pictureStem } from './layout';
import type { BurritoReader } from './source';

function picture(path: string, mimeType = 'image/webp'): ListedIngredient {
  return { key: `ingredients/${path}`, path, entry: { checksum: { md5: 'm' }, mimeType, size: 1 } };
}

function readerOf(ingredients: readonly ListedIngredient[]): Pick<BurritoReader, 'ingredients'> {
  return { ingredients };
}

describe('the name a picture answers to', () => {
  it('is its file name without the last extension', () => {
    expect(pictureStem('obs-en-01-01.jpg')).toBe('obs-en-01-01');
    expect(pictureStem('obs-en-01-01.webp')).toBe('obs-en-01-01');
    expect(pictureStem('obs-en-01-01.360px.jpg')).toBe('obs-en-01-01.360px');
    expect(pictureStem('obs-en-01-01')).toBe('obs-en-01-01');
    expect(pictureStem('.hidden')).toBe('.hidden');
  });

  it('lists the pictures of a burrito by name and by that stem, the first name in order taking a shared stem', () => {
    const reader = readerOf([
      picture('images/obs-en-01-02.webp'),
      picture('images/obs-en-01-01.webp'),
      picture('images/obs-en-01-01.jpg', 'image/jpeg'),
      picture('images/readme.md', 'text/markdown'),
      picture('other/obs-en-01-03.webp'),
    ]);
    expect([...imageKeys(reader).entries()]).toEqual([
      ['obs-en-01-02.webp', 'ingredients/images/obs-en-01-02.webp'],
      ['obs-en-01-01.webp', 'ingredients/images/obs-en-01-01.webp'],
      ['obs-en-01-01.jpg', 'ingredients/images/obs-en-01-01.jpg'],
    ]);
    expect([...imageStemKeys(reader).entries()]).toEqual([
      ['obs-en-01-01', 'ingredients/images/obs-en-01-01.jpg'],
      ['obs-en-01-02', 'ingredients/images/obs-en-01-02.webp'],
    ]);
  });
});
