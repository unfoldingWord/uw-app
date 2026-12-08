import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fixtureReencoding } from '@sim/pictures';
import { createWorld, type World } from '@sim/world';
import { carriedAssetCount, placeStandIns, readCarriedLock } from '../bundle/carried';
import { carriedNameOf, carryRecipe, compressed, opened, recipeOf } from './carry';
import { fetchBundled } from './fetch';
import { lockPath, lockText, parseLock, platformModule, platformModulePath, type BundledLock } from './lock';
import { resolveLock } from './resolve';
import type { ReadUrl } from './sources';

const directories: string[] = [];

function sha256Of(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function scratch(): string {
  const directory = mkdtempSync(join(tmpdir(), 'uw-bundled-'));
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

let fixtureLock: Promise<BundledLock> | undefined;

function qaaLock(): Promise<BundledLock> {
  fixtureLock ??= resolveLock(createWorld(), 'qaa', served(createWorld()), {
    reencoding: fixtureReencoding,
    today: () => new Date('2026-11-06T04:17:00Z'),
    committed: undefined,
  });
  return fixtureLock;
}

describe('the bundled lock', () => {
  it('resolves the default pack and the pictures the way a download would, and reads back', async () => {
    const lock = await qaaLock();
    expect(lock.archives.map((archive) => [archive.file, archive.pack, archive.row])).toEqual([
      ['qaa_obs.zip', 'language:qaa', 'stories'],
      ['qaa_obs_sq.zip', 'language:qaa', 'storyHelps'],
      ['qaa_obs_tn.zip', 'language:qaa', 'storyHelps'],
      ['qaa_obs_twl.zip', 'language:qaa', 'storyHelps'],
      ['qaa_ta.zip', 'language:qaa', 'articles'],
      ['qaa_tn.zip', 'language:qaa', 'notes'],
      ['qaa_tq.zip', 'language:qaa', 'questions'],
      ['qaa_tw.zip', 'language:qaa', 'articles'],
      ['qaa_twl.zip', 'language:qaa', 'wordLinks'],
      ['qaa_ult.zip', 'language:qaa', 'text'],
      ['qaa_ust.zip', 'language:qaa', 'text'],
      ['obs_images.zip', 'image:obs', 'images'],
    ]);
    const read = parseLock(await lockText(lock));
    expect(read.ok && read.lock).toEqual(lock);
  });

  it('keeps the committed date on a later day when the releases are unchanged, and dates a change', async () => {
    const committed = await qaaLock();
    const later = () => new Date('2026-12-02T04:17:00Z');
    const unchanged = await resolveLock(createWorld(), 'qaa', served(createWorld()), {
      reencoding: fixtureReencoding,
      today: later,
      committed,
    });
    expect(unchanged.resolved).toBe('2026-11-06');
    expect(await lockText(unchanged)).toBe(await lockText(committed));
    const [first, ...rest] = committed.archives;
    expect(first).toBeDefined();
    const behind: BundledLock = {
      ...committed,
      archives: [...rest, ...(first ? [{ ...first, tag: 'v0' }] : [])],
    };
    const moved = await resolveLock(createWorld(), 'qaa', served(createWorld()), {
      reencoding: fixtureReencoding,
      today: later,
      committed: behind,
    });
    expect(moved.resolved).toBe('2026-12-02');
    expect(moved.archives).toEqual(committed.archives);
  });

  it('refuses a lock that would ship nothing, or anything it cannot pin to a Door43 release', async () => {
    const lock = await qaaLock();
    const [first] = lock.archives;
    expect(first).toBeDefined();
    const withFirst = (change: Record<string, unknown>) =>
      JSON.stringify({ ...lock, archives: [{ ...first, ...change }] });
    expect(parseLock('not json')).toEqual({ ok: false, reason: 'the lock file is not JSON' });
    expect(parseLock(JSON.stringify({ ...lock, archives: [] }))).toMatchObject({ ok: false });
    expect(parseLock(withFirst({ url: 'https://example.com/qaa_obs.zip' }))).toMatchObject({ ok: false });
    expect(parseLock(withFirst({ content: { ...first?.content, digest: 'abc' } }))).toMatchObject({
      ok: false,
    });
    expect(
      parseLock(withFirst({ content: { ...first?.content, metadata: { identification: 'abc' } } })),
    ).toMatchObject({ ok: false });
    expect(parseLock(withFirst({ content: { ...first?.content, metadata: {} } }))).toMatchObject({
      ok: false,
    });
    expect(parseLock(withFirst({ content: { ...first?.content, metadata: undefined } }))).toMatchObject({
      ok: false,
    });
    expect(parseLock(withFirst({ content: undefined }))).toMatchObject({ ok: false });
    expect(parseLock(JSON.stringify({ ...lock, version: 1 }))).toMatchObject({ ok: false });
    expect(parseLock(JSON.stringify({ ...lock, version: 2 }))).toMatchObject({ ok: false });
    expect(parseLock(JSON.stringify({ ...lock, version: 3 }))).toMatchObject({ ok: false });
    expect(parseLock(JSON.stringify({ ...lock, version: 4 }))).toMatchObject({ ok: false });
    const images = lock.archives.find((archive) => archive.row === 'images');
    expect(images?.reencoded).toEqual({ format: 'webp', quality: 50, effort: 6 });
    const withImages = (change: Record<string, unknown>) =>
      JSON.stringify({ ...lock, archives: [{ ...images, ...change }] });
    expect(parseLock(withImages({}))).toMatchObject({ ok: true });
    expect(parseLock(withImages({ reencoded: undefined }))).toMatchObject({ ok: false });
    expect(parseLock(withImages({ reencoded: { format: 'avif', quality: 50, effort: 6 } }))).toMatchObject({
      ok: false,
    });
    expect(parseLock(withImages({ reencoded: { format: 'webp', quality: 0, effort: 6 } }))).toMatchObject({
      ok: false,
    });
    expect(parseLock(withFirst({ reencoded: { format: 'webp', quality: 50, effort: 6 } }))).toMatchObject({
      ok: false,
    });
    expect(parseLock(withFirst({ file: 'qaa-obs.zip' }))).toMatchObject({ ok: false });
    expect(parseLock(withFirst({ pack: 'image:obs' }))).toMatchObject({ ok: false });
    expect(readCarriedLock(join(scratch(), 'missing.json'))).toMatch(/missing/);
  });

  it('pins the committed English lock, and the platform module is generated from it', async () => {
    const read = parseLock(readFileSync(lockPath, 'utf8'));
    expect(read.ok).toBe(true);
    if (!read.ok) {
      return;
    }
    expect(read.lock.language).toBe('en');
    expect(read.lock.archives.some((archive) => archive.resource === 'en_ult')).toBe(true);
    expect(read.lock.archives.some((archive) => archive.row === 'images')).toBe(true);
    expect(readFileSync(platformModulePath, 'utf8')).toBe(await platformModule(read.lock));
  });

  it('imports each archive as the compressed file a build carries, under the name the kernel opens', async () => {
    const lock = await qaaLock();
    const source = await platformModule(lock);
    expect(source).toContain("import qaaUltArchive from '@content/bundled/qaa_ult.br';");
    expect(source).toContain("file: 'qaa_ult.zip'");
    expect(source).not.toMatch(/@content\/bundled\/[a-z0-9_]+\.zip/);
  });
});

describe('bundled:fetch', () => {
  it('writes exactly the locked archives, compressed, verified, placeable offline, and keeps them on a second run', async () => {
    const lock = await qaaLock();
    const directory = scratch();
    writeFileSync(join(directory, 'stale.zip'), 'left from an older lock');
    const first = await fetchBundled(lock, served(createWorld()), directory, fixtureReencoding);
    expect(first.written).toHaveLength(lock.archives.length);
    expect(first.removed).toEqual(['stale.zip']);
    expect(readdirSync(directory).sort()).toEqual(
      lock.archives.map((archive) => carriedNameOf(archive.file)).sort(),
    );
    for (const archive of lock.archives) {
      const stored = opened(readFileSync(join(directory, carriedNameOf(archive.file))));
      expect(recipeOf(stored), archive.file).toBe(carryRecipe);
      expect(stored.byteLength, `${archive.file} is the size the lock records`).toBe(archive.bytes);
    }
    expect(first.placed).toBe(lock.archives.reduce((sum, archive) => sum + archive.bytes, 0));
    expect(first.bytes).toBeLessThan(first.placed / 2);
    expect(first.archives.map((archive) => archive.file)).toEqual(
      lock.archives.map((archive) => carriedNameOf(archive.file)),
    );
    const second = await fetchBundled(lock, served(createWorld()), directory, fixtureReencoding);
    expect(second.kept).toHaveLength(lock.archives.length);
    expect(second.written).toEqual([]);
    expect(second.bytes).toBe(first.bytes);
  });

  it('carries the same bytes whenever and wherever it runs', async () => {
    const lock = await qaaLock();
    const [here, there] = [scratch(), scratch()];
    await fetchBundled(lock, served(createWorld()), here, fixtureReencoding);
    await fetchBundled(lock, served(createWorld()), there, fixtureReencoding);
    for (const archive of lock.archives) {
      const name = carriedNameOf(archive.file);
      expect(sha256Of(readFileSync(join(there, name))), name).toBe(sha256Of(readFileSync(join(here, name))));
    }
  });

  it('makes again a carried file that is cut short, damaged or not made by this recipe, and keeps the rest', async () => {
    const lock = await qaaLock();
    const directory = scratch();
    await fetchBundled(lock, served(createWorld()), directory, fixtureReencoding);
    const pathOf = (file: string): string => join(directory, carriedNameOf(file));
    const sound = new Map(lock.archives.map((archive) => [archive.file, readFileSync(pathOf(archive.file))]));
    const whole = (file: string): Buffer => sound.get(file) ?? Buffer.alloc(0);
    const cutShort = whole('qaa_ult.zip').subarray(0, Math.floor(whole('qaa_ult.zip').byteLength / 2));
    const damaged = Buffer.from(whole('qaa_tn.zip'));
    damaged.fill(0xff, Math.floor(damaged.byteLength / 2), Math.floor(damaged.byteLength / 2) + 32);
    const source = await served(createWorld())(
      lock.archives.find((archive) => archive.file === 'qaa_tq.zip')?.url ?? '',
    );
    writeFileSync(pathOf('qaa_ult.zip'), cutShort);
    writeFileSync(pathOf('qaa_tn.zip'), damaged);
    writeFileSync(pathOf('qaa_tq.zip'), await compressed(source));
    writeFileSync(pathOf('qaa_ta.zip'), source);
    const again = await fetchBundled(lock, served(createWorld()), directory, fixtureReencoding);
    expect([...again.written].sort()).toEqual(['qaa_ta.br', 'qaa_tn.br', 'qaa_tq.br', 'qaa_ult.br']);
    expect(again.kept).toHaveLength(lock.archives.length - 4);
    for (const archive of lock.archives) {
      expect(sha256Of(readFileSync(pathOf(archive.file))), archive.file).toBe(sha256Of(whole(archive.file)));
    }
  });
});

describe('npm run bundle with carried content', () => {
  it('stands in only for archives not fetched, and removes only its stand-ins', async () => {
    const lock = await qaaLock();
    const directory = scratch();
    const [kept] = lock.archives;
    const keptName = carriedNameOf(kept?.file ?? '');
    writeFileSync(join(directory, keptName), 'fetched');
    const standIns = placeStandIns(lock, directory);
    expect(standIns.placed).toHaveLength(lock.archives.length - 1);
    expect(standIns.placed.every((file) => file.endsWith('.br'))).toBe(true);
    standIns.remove();
    expect(existsSync(join(directory, keptName))).toBe(true);
    expect(readdirSync(directory)).toEqual([keptName]);
  });

  it('gives every stand-in its own bytes, since Metro keeps one asset per content hash', async () => {
    const lock = await qaaLock();
    const directory = join(scratch(), 'bundled');
    const standIns = placeStandIns(lock, directory);
    const hashes = new Set(standIns.placed.map((file) => sha256Of(readFileSync(join(directory, file)))));
    expect(hashes.size).toBe(lock.archives.length);
    standIns.remove();
    expect(existsSync(directory)).toBe(false);
  });

  it('counts the compressed archives an export carries per platform', () => {
    const metadata = {
      fileMetadata: {
        android: { assets: [{ ext: 'br' }, { ext: 'png' }, { ext: 'br' }, { ext: 'zip' }] },
        ios: {},
      },
    };
    expect(carriedAssetCount(metadata, 'android')).toBe(2);
    expect(carriedAssetCount(metadata, 'ios')).toBe(0);
  });
});
