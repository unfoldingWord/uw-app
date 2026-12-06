import { describe, expect, it } from 'vitest';
import type { Ports } from '@lib/ports';
import { createMemoryAudio } from './audio';
import { createMemoryBundled } from './bundled';
import { createMemoryClipboard } from './clipboard';
import { createMemoryClock } from './clock';
import { portContract, runPortContract, type ContractSubject } from './contract';
import { createMemoryDb } from './db';
import { createMemoryFiles } from './files';
import { createMemoryHttp, createMemoryNetwork } from './http';
import { createMemoryIds } from './ids';
import { createMemoryKv } from './kv';
import { createMemoryLocale } from './locale';
import { createMemoryPicker } from './picker';
import { createMemoryShareSheet } from './share-sheet';
import { createTransportBus } from './transport';

const fixtureUrl = 'https://git.door43.org/unfoldingWord/qaa_ult/sb/v1.zip';
const escapingUrl = 'https://git.door43.org/unfoldingWord/qaa_ult/sb/escape.zip';
const contractClip = { kind: 'file', path: 'contract/clip.mp3' } as const;
const fixtureBody = new TextEncoder().encode('a burrito archive of some length');
const carriedBody = new TextEncoder().encode('an archive the app carries inside it');
const lockedApproximateBytes = carriedBody.byteLength + 2;
const carried = {
  file: 'qaa_ult.zip',
  pack: 'language:qaa',
  row: 'text',
  publisher: 'unfoldingWord',
  resource: 'qaa_ult',
  language: 'qaa',
  tag: 'v1',
  commit: 'c0ffee',
  title: 'Fixture Literal Text',
  subject: 'Aligned Bible',
  published: '2026-09-01T00:00:00Z',
  bytes: lockedApproximateBytes,
} as const;

function memorySubject(index: number): ContractSubject {
  const clock = createMemoryClock();
  const files = createMemoryFiles();
  const network = createMemoryNetwork();
  network.serve(fixtureUrl, { body: fixtureBody });
  network.serve(escapingUrl, { body: '', redirect: 'https://tracker.example/landing' });
  const audio = createMemoryAudio({ clock });
  audio.provide(contractClip, 30_000);
  const ports: Ports = {
    clock,
    ids: createMemoryIds(),
    files,
    db: createMemoryDb(),
    kv: createMemoryKv(),
    http: createMemoryHttp({ network, files }),
    transport: createTransportBus().transport({ platform: 'ios' }),
    audio,
    shareSheet: createMemoryShareSheet(),
    clipboard: createMemoryClipboard(),
    picker: createMemoryPicker(),
    bundled: createMemoryBundled(files, {
      archives: [carried],
      bytes: new Map([[carried.file, carriedBody]]),
    }),
    locale: createMemoryLocale(),
  };
  let external = 0;
  return {
    ports,
    scratch: `contract/${index}`,
    offerExternal: async (data) => {
      external += 1;
      const uri = `content://picker/${external}`;
      files.offerExternal(uri, data);
      return uri;
    },
    http: { url: fixtureUrl, body: fixtureBody, redirectsOffAllowlist: escapingUrl },
    audio: contractClip,
  };
}

describe('port contract, against the memory adapters', () => {
  it('holds for every case, the suite a device runs against the platform adapters', async () => {
    const results = await runPortContract(async (index) => memorySubject(index));
    expect(results.filter((result) => result.outcome === 'fail')).toEqual([]);
    expect(results).toHaveLength(portContract.length);
    expect(new Set(results.map((result) => result.port))).toEqual(
      new Set([
        'files',
        'db',
        'kv',
        'http',
        'clock',
        'ids',
        'locale',
        'audio',
        'transport',
        'clipboard',
        'bundled',
      ]),
    );
  });

  it('reports a case that breaks the contract instead of passing it', async () => {
    const results = await runPortContract(async (index) => {
      const subject = memorySubject(index);
      const rename = subject.ports.files.rename;
      subject.ports.files.rename = async (from, to) => {
        await subject.ports.files.remove(to);
        await rename(from, to);
      };
      return subject;
    });
    expect(results.filter((result) => result.outcome === 'fail').map((result) => result.name)).toEqual([
      'renames to a free name only, and never replaces what is there',
    ]);
  });

  it('reports a clipboard that refuses text with more than one line', async () => {
    const results = await runPortContract(async (index) => {
      const subject = memorySubject(index);
      const copy = subject.ports.clipboard.copy;
      subject.ports.clipboard.copy = async (text) => {
        if (text.includes('\n')) {
          throw new Error('one line only');
        }
        await copy(text);
      };
      return subject;
    });
    expect(results.filter((result) => result.outcome === 'fail').map((result) => result.name)).toEqual([
      'takes plain, multi-line and right-to-left text',
    ]);
  });
});
