import { describe, expect, it } from 'vitest';
import type { BundledArchive } from '../ports';
import { carriedMissing, carriedRelease } from './carried';
import type { InstalledBurrito, InstalledPack } from './types';

function archive(resource: string, tag: string): BundledArchive {
  return {
    file: `${resource}.zip`,
    pack: 'language:qaa',
    row: resource === 'qaa_ult' ? 'text' : 'notes',
    publisher: 'unfoldingWord',
    resource,
    language: 'qaa',
    tag,
    commit: 'c0ffee',
    title: resource,
    subject: 'Aligned Bible',
    published: '2026-09-01T00:00:00Z',
    bytes: 1,
  };
}

function burrito(resource: string, tag: string, publisher = 'unfoldingWord'): InstalledBurrito {
  return {
    root: `packs/language/qaa/i/${publisher}/${resource}`,
    row: resource === 'qaa_ult' ? 'text' : 'notes',
    bytes: 1,
    source: 'catalog',
    provenance: {
      publisher,
      resource,
      language: 'qaa',
      tag,
      commit: 'c0ffee',
      licence: 'CC BY-SA 4.0',
      title: resource,
    },
  };
}

function holding(...burritos: InstalledBurrito[]): InstalledPack {
  return { pack: 'language:qaa', kind: 'language', language: 'qaa', source: 'bundled', bytes: 1, burritos };
}

describe('the carried archives a pack still lacks (ON-5, LA-7)', () => {
  const carried = [archive('qaa_ult', 'v2'), archive('qaa_tn', 'v2')];

  it('is every carried archive when the pack is not on the phone', () => {
    expect(carriedMissing(carried, undefined).map((item) => item.resource)).toEqual(['qaa_ult', 'qaa_tn']);
  });

  it('is the archive that did not arrive beside the ones that did', () => {
    expect(carriedMissing(carried, holding(burrito('qaa_ult', 'v2'))).map((item) => item.resource)).toEqual([
      'qaa_tn',
    ]);
  });

  it('counts a release of the carried resource at any tag as present, so placement never moves a tag', () => {
    expect(carriedMissing(carried, holding(burrito('qaa_ult', 'v2'), burrito('qaa_tn', 'v10')))).toEqual([]);
    expect(carriedMissing(carried, holding(burrito('qaa_ult', 'v1'), burrito('qaa_tn', 'v1')))).toEqual([]);
  });

  it('treats the same resource from another publisher as a different resource', () => {
    const found = carriedMissing(
      carried,
      holding(burrito('qaa_ult', 'v1'), burrito('qaa_tn', 'v2', 'Other')),
    );
    expect(found.map((item) => item.resource)).toEqual(['qaa_tn']);
  });

  it('names a missing carried archive as the release a screen lists', () => {
    expect(carriedRelease(archive('qaa_tn', 'v2'))).toMatchObject({
      publisher: 'unfoldingWord',
      resource: 'qaa_tn',
      tag: 'v2',
      title: 'qaa_tn',
      row: 'notes',
      archiveUrl: 'https://git.door43.org/unfoldingWord/qaa_tn/sb/v2.zip',
    });
  });
});
