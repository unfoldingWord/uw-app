import { describe, expect, it } from 'vitest';
import { createCarriedBundled, type CarriedArchive, type CarriedDevice } from './carried';
import { isPortError } from './errors';

const cache = 'file:///data/user/0/app/cache/';
const decodedDirectory = `${cache}uw-carried/`;

function archive(file: string, asset: number): CarriedArchive {
  return {
    file,
    pack: 'language:en',
    row: 'text',
    publisher: 'unfoldingWord',
    resource: file.replace(/\.zip$/, ''),
    language: 'en',
    tag: 'v1',
    commit: 'a'.repeat(40),
    title: file,
    subject: 'Aligned Bible',
    published: '2026-01-01T00:00:00Z',
    bytes: 1000,
    asset,
  };
}

const carried = [archive('en_ult.zip', 1), archive('en_ust.zip', 2)];

type Scripted = {
  device: CarriedDevice;
  files: Set<string>;
  log: string[];
  running: { now: number; most: number };
  refuse: Map<string, { ok: false; rule: string } | Error>;
  stale: Set<number>;
};

function scripted(): Scripted {
  const files = new Set<string>();
  const log: string[] = [];
  const running = { now: 0, most: 0 };
  const refuse = new Map<string, { ok: false; rule: string } | Error>();
  const stale = new Set<number>();
  const assetUri = (asset: number): string => `${cache}ExponentAsset-${asset}.br`;
  const device: CarriedDevice = {
    locate: async (asset, again) => {
      log.push(`locate ${asset}${again ? ' again' : ''}`);
      if (again || !stale.has(asset)) {
        files.add(assetUri(asset));
      }
      return assetUri(asset);
    },
    exists: (uri) => files.has(uri),
    discard: (uri) => {
      log.push(`discard ${uri.slice(cache.length)}`);
      files.delete(uri);
    },
    decodedUri: (file) => `${decodedDirectory}${file}`,
    decompress: async (from, to, maxBytes) => {
      running.now += 1;
      running.most = Math.max(running.most, running.now);
      await new Promise((resolve) => setTimeout(resolve, 1));
      running.now -= 1;
      log.push(`decompress ${from.slice(cache.length)} ${maxBytes}`);
      const refused = refuse.get(to);
      if (refused instanceof Error) {
        files.add(to);
        throw refused;
      }
      if (refused !== undefined) {
        return refused;
      }
      files.add(to);
      return { ok: true, bytes: 1000 };
    },
  };
  return { device, files, log, running, refuse, stale };
}

async function codeOf(work: Promise<unknown>): Promise<string> {
  try {
    await work;
  } catch (error) {
    return isPortError(error) ? error.code : `not a port error: ${String(error)}`;
  }
  return 'resolved';
}

describe('the carried archives on a device', () => {
  it('lists what the app carries without the asset number', () => {
    const bundled = createCarriedBundled(carried, scripted().device);
    expect(bundled.archives().map((item) => item.file)).toEqual(['en_ult.zip', 'en_ust.zip']);
    expect(bundled.archives().every((item) => !('asset' in item))).toBe(true);
  });

  it('opens an archive as the zip its compressed asset decodes to, and drops the copy of the asset', async () => {
    const phone = scripted();
    const bundled = createCarriedBundled(carried, phone.device);
    const uri = await bundled.open('en_ult.zip');
    expect(uri).toBe(`${decodedDirectory}en_ult.zip`);
    expect([...phone.files]).toEqual([uri]);
    expect(phone.log).toEqual([
      'locate 1',
      `decompress ExponentAsset-1.br ${512 * 1024 * 1024}`,
      'discard ExponentAsset-1.br',
    ]);
  });

  it('decodes one archive at a time, so one decoder window is in memory', async () => {
    const phone = scripted();
    const bundled = createCarriedBundled(carried, phone.device);
    const opened = await Promise.all([
      bundled.open('en_ult.zip'),
      bundled.open('en_ust.zip'),
      bundled.open('en_ult.zip'),
    ]);
    expect(opened).toHaveLength(3);
    expect(phone.running.most).toBe(1);
  });

  it('asks for the asset again when the copy it was given before is gone', async () => {
    const phone = scripted();
    phone.stale.add(1);
    const bundled = createCarriedBundled(carried, phone.device);
    await expect(bundled.open('en_ult.zip')).resolves.toBe(`${decodedDirectory}en_ult.zip`);
    expect(phone.log.slice(0, 2)).toEqual(['locate 1', 'locate 1 again']);
  });

  it('fails with a code and leaves nothing behind when the asset is cut short or damaged', async () => {
    const phone = scripted();
    phone.refuse.set(`${decodedDirectory}en_ult.zip`, { ok: false, rule: 'archive-unreadable' });
    const bundled = createCarriedBundled(carried, phone.device);
    expect(await codeOf(bundled.open('en_ult.zip'))).toBe('files.io');
    expect([...phone.files]).toEqual([]);
    await expect(bundled.open('en_ust.zip')).resolves.toBe(`${decodedDirectory}en_ust.zip`);
  });

  it('says the phone is full when the decoded zip does not fit, and removes the part it wrote', async () => {
    const phone = scripted();
    phone.refuse.set(
      `${decodedDirectory}en_ult.zip`,
      new Error('write failed: ENOSPC (No space left on device)'),
    );
    const bundled = createCarriedBundled(carried, phone.device);
    expect(await codeOf(bundled.open('en_ult.zip'))).toBe('files.no-space');
    expect([...phone.files]).toEqual([]);
    phone.refuse.set(`${decodedDirectory}en_ult.zip`, new Error('the module is not in this build'));
    expect(await codeOf(bundled.open('en_ult.zip'))).toBe('files.io');
  });

  it('refuses an archive the app does not carry, and an asset with no file', async () => {
    const phone = scripted();
    const bundled = createCarriedBundled(carried, {
      ...phone.device,
      locate: async (asset) => (asset === 1 ? undefined : Promise.reject(new Error('no such resource'))),
    });
    expect(await codeOf(bundled.open('not-carried.zip'))).toBe('files.not-found');
    expect(await codeOf(bundled.open('en_ult.zip'))).toBe('files.not-found');
    expect(await codeOf(bundled.open('en_ust.zip'))).toBe('files.not-found');
  });
});
