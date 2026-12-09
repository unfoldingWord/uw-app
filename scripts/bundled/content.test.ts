import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readArchive, writeArchive } from '@lib/burrito/archive';
import { fromUtf8, md5Hex, metadataPath, utf8 } from '@lib/burrito/files';
import { validate } from '@lib/burrito/validate';
import { packRows } from '@lib/packs/burrito';
import { fixtureReencoding, reencodedOf } from '@sim/pictures';
import { createWorld, type World } from '@sim/world';
import { carriedNameOf, compressed, opened, storedArchive } from './carry';
import { BundledUnverified, fetchBundled } from './fetch';
import { driftOf, lockText, type BundledLock, type LockedArchive } from './lock';
import { resolveLock } from './resolve';
import type { ReadUrl } from './sources';

type Metadata = {
  meta: { generator: { softwareVersion: string }; dateCreated?: string };
  identification: {
    primary: { dcs: Record<string, { revision: string }> };
    upstream?: { dcs: Record<string, { revision: string }>[] };
    name: Record<string, string>;
  };
  languages: unknown[];
  copyright: { shortStatements: { statement: string }[] };
  ingredients: Record<
    string,
    { checksum: { md5: string }; mimeType: string; size: number; scope?: Record<string, string[]> }
  >;
};

type Rewrite = (files: Map<string, Uint8Array>, metadata: Metadata) => void;

const directories: string[] = [];

function scratch(): string {
  const directory = mkdtempSync(join(tmpdir(), 'uw-bundled-content-'));
  directories.push(directory);
  return directory;
}

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function served(world: World): ReadUrl {
  return async (url) => {
    const route = world.network.lookup(url);
    if (route === undefined || !(route.body instanceof Uint8Array)) {
      throw new Error(`${url} is not served`);
    }
    return route.body.slice();
  };
}

function rewritten(bytes: Uint8Array, rewrite: Rewrite): Uint8Array {
  const read = readArchive(bytes);
  if (!read.ok) {
    throw new Error(`the fixture archive is unreadable: ${read.rule}`);
  }
  const files = new Map(read.files);
  const metadata = JSON.parse(fromUtf8(files.get(metadataPath) ?? new Uint8Array())) as Metadata;
  metadata.meta.generator.softwareVersion = 'v9.9.9';
  metadata.meta.dateCreated = '2026-12-06T00:00:00.000Z';
  rewrite(files, metadata);
  const reordered = Object.fromEntries(Object.entries(metadata).reverse());
  files.set(metadataPath, utf8(`${JSON.stringify(reordered, null, 4)}\n`));
  return writeArchive(files, { root: read.root, mtime: new Date(2026, 11, 6, 0, 0, 0) });
}

function rewriting(target: string, rewrite: Rewrite): ReadUrl {
  const honest = served(createWorld());
  return async (url) => {
    const bytes = await honest(url);
    return url === target ? rewritten(bytes, rewrite) : bytes;
  };
}

let fixtureLock: Promise<BundledLock> | undefined;

function qaaLock(): Promise<BundledLock> {
  fixtureLock ??= resolveLock(createWorld(), 'qaa', served(createWorld()), {
    reencoding: fixtureReencoding,
    today: () => new Date('2026-11-06T04:17:00Z'),
    committed: undefined,
  });
  return fixtureLock;
}

async function archiveNamed(file: string): Promise<LockedArchive> {
  const found = (await qaaLock()).archives.find((archive) => archive.file === file);
  if (found === undefined) {
    throw new Error(`the qaa lock has no ${file}`);
  }
  return found;
}

function relocked(read: ReadUrl, committed: BundledLock): Promise<BundledLock> {
  return resolveLock(createWorld(), 'qaa', read, {
    reencoding: fixtureReencoding,
    today: () => new Date('2026-12-06T04:17:00Z'),
    committed,
  });
}

const converterOnly: Rewrite = () => undefined;

const extraIngredient = 'ingredients/extra.md';

function edited(bytes: Uint8Array): Uint8Array {
  return utf8(fromUtf8(bytes).replace(/[a-z](?=[^a-z]*$)/, (letter) => letter.toUpperCase()));
}

function changedIngredient(path: string): Rewrite {
  return (files, metadata) => {
    const changed = edited(files.get(path) ?? new Uint8Array());
    files.set(path, changed);
    const entry = metadata.ingredients[path];
    if (entry !== undefined) {
      metadata.ingredients[path] = { ...entry, checksum: { md5: md5Hex(changed) }, size: changed.length };
    }
  };
}

const addedIngredient: Rewrite = (files, metadata) => {
  const bytes = utf8('# An added note\n');
  files.set(extraIngredient, bytes);
  metadata.ingredients[extraIngredient] = {
    checksum: { md5: md5Hex(bytes) },
    mimeType: 'text/markdown',
    size: bytes.length,
  };
};

function removedIngredient(path: string): Rewrite {
  return (files, metadata) => {
    files.delete(path);
    metadata.ingredients = Object.fromEntries(
      Object.entries(metadata.ingredients).filter(([listed]) => listed !== path),
    );
  };
}

const movedPrimary: Rewrite = (_files, metadata) => {
  for (const pin of Object.values(metadata.identification.primary.dcs)) {
    pin.revision = 'f'.repeat(40);
  }
};

function withUpstream(revision: string): Rewrite {
  return (_files, metadata) => {
    metadata.identification.upstream = { dcs: [{ 'qaa/qaa_tw': { revision } }] };
  };
}

const renamed: Rewrite = (_files, metadata) => {
  metadata.identification.name = { en: 'Not the stories' };
};

const relicensed: Rewrite = (_files, metadata) => {
  metadata.copyright.shortStatements = [{ statement: 'All rights reserved, no redistribution' }];
};

const relanguaged: Rewrite = (_files, metadata) => {
  metadata.languages = [{ tag: 'fr', name: { en: 'French' } }];
};

function rescoped(path: string): Rewrite {
  return (_files, metadata) => {
    const entry = metadata.ingredients[path];
    if (entry !== undefined) {
      metadata.ingredients[path] = { ...entry, scope: { GEN: ['1-2'] } };
    }
  };
}

function staleChecksum(path: string): Rewrite {
  return (files) => {
    files.set(path, edited(files.get(path) ?? new Uint8Array()));
  };
}

describe('a converter that rewrites every archive without changing its content', () => {
  it('leaves the lock unchanged and its date kept, and fetch accepts the new bytes', async () => {
    const committed = await qaaLock();
    const stories = await archiveNamed('qaa_obs.zip');
    const read = rewriting(stories.url, converterOnly);
    const relocks = await relocked(read, committed);
    expect(driftOf(committed, relocks)).toEqual([]);
    expect(await lockText(relocks)).toBe(await lockText(committed));
    const directory = scratch();
    const report = await fetchBundled(committed, read, directory, fixtureReencoding);
    expect(report.written).toHaveLength(committed.archives.length);
    const served = readArchive(await read(stories.url));
    const carried = readArchive(opened(readFileSync(join(directory, carriedNameOf(stories.file)))));
    expect(served.ok && carried.ok && carried.files).toEqual(served.ok && served.files);
    for (const archive of committed.archives) {
      const files = readArchive(opened(readFileSync(join(directory, carriedNameOf(archive.file)))));
      expect(files.ok && validate(files.files, { rows: packRows }).ok).toBe(true);
    }
  });
});

describe('a real change in an archive content', () => {
  const changes: readonly [string, string, Rewrite, RegExp][] = [
    [
      'a changed ingredient',
      'qaa_tn.zip',
      changedIngredient('ingredients/RUT.tsv'),
      /ingredients\/RUT\.tsv|digest/,
    ],
    ['an added ingredient', 'qaa_tn.zip', addedIngredient, /ingredients/],
    ['a removed ingredient', 'qaa_ult.zip', removedIngredient('ingredients/NEH.usfm'), /ingredients/],
    ['another primary revision', 'qaa_tq.zip', movedPrimary, /primary/],
    ['an upstream it did not name', 'qaa_obs_twl.zip', withUpstream('a'.repeat(40)), /upstream/],
    ['another title', 'qaa_obs.zip', renamed, /metadata\.json differs in identification/],
    ['another licence statement', 'qaa_obs.zip', relicensed, /metadata\.json differs in copyright/],
    ['another language', 'qaa_obs.zip', relanguaged, /metadata\.json differs in languages/],
    [
      'another ingredient scope',
      'qaa_obs_twl.zip',
      rescoped('ingredients/OBS.tsv'),
      /metadata\.json differs in ingredients/,
    ],
  ];

  it.each(changes)('%s is drift for the lock', async (_name, file, change, said) => {
    const committed = await qaaLock();
    const archive = await archiveNamed(file);
    const relocks = await relocked(rewriting(archive.url, change), committed);
    const drift = driftOf(committed, relocks);
    expect(drift).toHaveLength(1);
    expect(drift[0]).toContain(file);
    expect(drift[0]).toMatch(said);
    expect(relocks.resolved).toBe('2026-12-06');
  });

  it.each(changes)('%s is refused by fetch', async (_name, file, change, said) => {
    const committed = await qaaLock();
    const archive = await archiveNamed(file);
    const fetching = fetchBundled(committed, rewriting(archive.url, change), scratch(), fixtureReencoding);
    await expect(fetching).rejects.toBeInstanceOf(BundledUnverified);
    await expect(fetching).rejects.toThrow(file);
    await expect(fetching).rejects.toThrow(said);
  });

  it('pins the upstream revision an archive names, and a moved one is drift and refused', async () => {
    const archive = await archiveNamed('qaa_obs_twl.zip');
    const named = rewriting(archive.url, withUpstream('a'.repeat(40)));
    const committed = await relocked(named, await qaaLock());
    const pinned = committed.archives.find((item) => item.file === archive.file);
    expect(pinned?.content.upstream).toEqual([{ repository: 'qaa/qaa_tw', revision: 'a'.repeat(40) }]);
    const moved = rewriting(archive.url, withUpstream('b'.repeat(40)));
    const drift = driftOf(committed, await relocked(moved, committed));
    expect(drift).toHaveLength(1);
    expect(drift[0]).toMatch(/upstream qaa\/qaa_tw/);
    const fetching = fetchBundled(committed, moved, scratch(), fixtureReencoding);
    await expect(fetching).rejects.toBeInstanceOf(BundledUnverified);
    await expect(fetching).rejects.toThrow(/upstream/);
  });
});

describe('an archive whose bytes no longer match its own checksums', () => {
  it('is refused by fetch through the content validator, though its pins are unchanged', async () => {
    const committed = await qaaLock();
    const archive = await archiveNamed('qaa_tn.zip');
    const fetching = fetchBundled(
      committed,
      rewriting(archive.url, staleChecksum('ingredients/RUT.tsv')),
      scratch(),
      fixtureReencoding,
    );
    await expect(fetching).rejects.toBeInstanceOf(BundledUnverified);
    await expect(fetching).rejects.toThrow(/content contract/);
  });
});

describe('the story pictures a build carries', () => {
  const picture = 'https://cdn.door43.org/obs/jpg/360px/obs-en-01-02.jpg';

  function repainted(read: ReadUrl): ReadUrl {
    return async (url) => {
      const bytes = await read(url);
      return url === picture ? bytes.map((byte, index) => (index === 30 ? byte ^ 1 : byte)) : bytes;
    };
  }

  it('are pinned by the JPEG pictures they are made from, so a changed source picture is drift and refused', async () => {
    const committed = await qaaLock();
    const images = await archiveNamed('obs_images.zip');
    expect(images.reencoded).toEqual(fixtureReencoding.recipe);
    const changed = repainted(served(createWorld()));
    const drift = driftOf(committed, await relocked(changed, committed));
    expect(drift).toHaveLength(1);
    expect(drift[0]).toContain('obs_images.zip');
    expect(drift[0]).toMatch(/digest/);
    const fetching = fetchBundled(committed, changed, scratch(), fixtureReencoding);
    await expect(fetching).rejects.toBeInstanceOf(BundledUnverified);
    await expect(fetching).rejects.toThrow(/obs_images\.zip.*digest/);
  });

  it('are carried as WebP that says which pictures and which recipe it was made from', async () => {
    const committed = await qaaLock();
    const images = await archiveNamed('obs_images.zip');
    const directory = scratch();
    await fetchBundled(committed, served(createWorld()), directory, fixtureReencoding);
    const carried = readArchive(opened(readFileSync(join(directory, carriedNameOf(images.file)))));
    expect(carried.ok).toBe(true);
    if (!carried.ok) {
      return;
    }
    const metadata = JSON.parse(fromUtf8(carried.files.get(metadataPath) ?? new Uint8Array())) as Metadata;
    const pictures = Object.entries(metadata.ingredients).filter(([path]) =>
      path.startsWith('ingredients/images/'),
    );
    expect(pictures.length).toBe(images.content.ingredients - 1);
    expect(pictures.every(([path, entry]) => path.endsWith('.webp') && entry.mimeType === 'image/webp')).toBe(
      true,
    );
    expect(reencodedOf(carried.files)).toEqual({
      from: 'image/jpeg',
      ...fixtureReencoding.recipe,
      encoder: fixtureReencoding.encoder,
      source: { ingredients: images.content.ingredients, digest: images.content.digest },
    });
    const report = validate(carried.files, { rows: packRows });
    expect(report.ok && report.row.id).toBe('images');
  });

  it('are refused when the lock pins another recipe than the build encodes with', async () => {
    const committed = await qaaLock();
    const other = { ...fixtureReencoding, recipe: { ...fixtureReencoding.recipe, quality: 80 } };
    const fetching = fetchBundled(committed, served(createWorld()), scratch(), other);
    await expect(fetching).rejects.toBeInstanceOf(BundledUnverified);
    await expect(fetching).rejects.toThrow(/recipe/);
    const relocks = await resolveLock(createWorld(), 'qaa', served(createWorld()), {
      reencoding: other,
      today: () => new Date('2026-12-08T04:17:00Z'),
      committed,
    });
    expect(driftOf(committed, relocks)).toEqual([
      'obs_images.zip: its pictures are re-encoded by another recipe',
    ]);
    expect(relocks.resolved).toBe('2026-12-08');
  });

  it('are made again when the carried file claims other source pictures or another recipe', async () => {
    const committed = await qaaLock();
    const images = await archiveNamed('obs_images.zip');
    const directory = scratch();
    await fetchBundled(committed, served(createWorld()), directory, fixtureReencoding);
    const path = join(directory, carriedNameOf(images.file));
    const sound = readFileSync(path);
    const read = readArchive(opened(sound));
    expect(read.ok).toBe(true);
    if (!read.ok) {
      return;
    }
    for (const [said, claimed] of [
      ['"quality": 50', '"quality": 51'],
      [images.content.digest, 'f'.repeat(64)],
      ['"from": "image/jpeg"', '"from": "image/png"'],
    ] as const) {
      const files = new Map(read.files);
      const metadata = fromUtf8(files.get(metadataPath) ?? new Uint8Array());
      expect(metadata).toContain(said);
      files.set(metadataPath, utf8(metadata.replace(said, claimed)));
      writeFileSync(path, await compressed(storedArchive(files)));
      const again = await fetchBundled(committed, served(createWorld()), directory, fixtureReencoding);
      expect(again.written, claimed).toEqual([carriedNameOf(images.file)]);
      expect(readFileSync(path).equals(sound), claimed).toBe(true);
    }
  });
});
