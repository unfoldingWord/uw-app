import assert from 'node:assert/strict';
import { imagePackId, languagePackId } from '@lib/domain/pack';
import { fixtureBundle } from '../bundled';
import type { SimDevice } from '../device';
import { scenario } from '../scenario';

const pack = languagePackId('qaa');

function installedOf(phone: SimDevice): string[] {
  return phone.kernel.packs.installed().map((item) => item.pack);
}

async function removeWhilePlacing(phone: SimDevice, label: string): Promise<void> {
  const placing = phone.kernel.packs.placeBundled();
  const removing = phone.kernel.packs.remove(pack);
  const [placed, removed] = await Promise.all([placing, removing]);
  assert.ok(removed.ok, `${label}: the removal succeeds`);
  assert.ok(
    placed.every((outcome) => !outcome.ok || outcome.pack.pack !== pack),
    `${label}: placement does not put the removed language back`,
  );
  assert.ok(!installedOf(phone).includes(pack), `${label}: the language is gone`);
  await phone.restart();
  phone.adapters.http.setOnline(false);
  assert.deepEqual(
    await phone.kernel.packs.placeBundled(),
    [],
    `${label}: nothing is placed on the next start`,
  );
  assert.deepEqual(installedOf(phone), [imagePackId], `${label}: and it stays removed`);
}

export default scenario(
  'ON-5',
  'a carried language the leader removes while placement is still running stays removed',
  async (world) => {
    const partial = await fixtureBundle('qaa');
    const notes = partial.archives.find((archive) => archive.resource === 'qaa_tn');
    const original = notes === undefined ? undefined : partial.bytes.get(notes.file);
    assert.ok(notes !== undefined && original !== undefined);
    const waiting = world.device('waiting', { bundled: partial });
    waiting.adapters.bundled.replace(notes.file, new Uint8Array([9]));
    await waiting.start();
    waiting.adapters.http.setOnline(false);
    await waiting.kernel.packs.placeBundled();
    waiting.adapters.bundled.replace(notes.file, original);
    await waiting.restart();
    waiting.adapters.http.setOnline(false);
    await removeWhilePlacing(waiting, 'partial and waiting for a retry');

    const unmarked = world.device('unmarked', { bundled: await fixtureBundle('qaa') });
    await unmarked.start();
    unmarked.adapters.http.setOnline(false);
    unmarked.adapters.db.failWrites(/INSERT OR IGNORE INTO bundled_packs/);
    await unmarked.kernel.packs.placeBundled();
    unmarked.adapters.db.failWrites(false);
    await unmarked.restart();
    unmarked.adapters.http.setOnline(false);
    await removeWhilePlacing(unmarked, 'whole but never marked');

    const upgraded = world.device('upgraded', { bundled: await fixtureBundle('qaa') });
    await upgraded.start();
    await upgraded.kernel.catalog.refresh();
    assert.ok((await upgraded.kernel.packs.installFromCatalog(pack)).ok);
    await upgraded.restart();
    await removeWhilePlacing(upgraded, 'downloaded before the app carried it');
  },
);
