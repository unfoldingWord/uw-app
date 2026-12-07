import assert from 'node:assert/strict';
import { languagePackId } from '@lib/domain/pack';
import { buildBundle } from '../bundled';
import type { SimDevice } from '../device';
import { scenario } from '../scenario';
import { createWorld } from '../world';

const pack = languagePackId('qaa');

function notesOf(phone: SimDevice): { tag: string | undefined; source: string | undefined } {
  const burritos = phone.kernel.packs.installed().find((item) => item.pack === pack)?.burritos ?? [];
  const notes = burritos.find((burrito) => burrito.provenance.resource === 'qaa_tn');
  return { tag: notes?.provenance.tag, source: notes?.source };
}

async function markedOf(phone: SimDevice): Promise<string[]> {
  const rows = await phone.adapters.db.all('SELECT pack FROM bundled_packs ORDER BY pack');
  return rows.map((row) => String(row.pack));
}

export default scenario(
  'LA-7',
  'a phone that downloaded a language before the app carried a newer release of it keeps what it has until the reader asks for the update',
  async (world) => {
    const later = createWorld();
    later.fixtures.publish('unfoldingWord', 'qaa_tn', 'v2');
    const bundled = await buildBundle(later, 'qaa');
    assert.equal(
      bundled.archives.find((archive) => archive.resource === 'qaa_tn')?.tag,
      'v2',
      'the app carries the newer notes',
    );

    const phone = world.device('phone', { bundled });
    await phone.start();
    assert.ok((await phone.kernel.catalog.refresh()).ok);
    const downloaded = await phone.kernel.packs.installFromCatalog(pack);
    assert.ok(downloaded.ok, downloaded.ok ? '' : downloaded.code);
    assert.deepEqual(notesOf(phone), { tag: 'v1', source: 'catalog' });
    const before = phone.kernel.packs.installed().find((item) => item.pack === pack)?.burritos;

    await phone.restart();
    const placed = await phone.kernel.packs.placeBundled();
    assert.ok(
      placed.every((outcome) => !outcome.ok || outcome.pack.pack !== pack),
      'nothing is placed over the language already on the phone',
    );
    assert.deepEqual(
      notesOf(phone),
      { tag: 'v1', source: 'catalog' },
      'the notes stay at the release the reader has',
    );
    assert.deepEqual(
      phone.kernel.packs.installed().find((item) => item.pack === pack)?.burritos,
      before,
      'nothing in the pack is replaced',
    );
    assert.ok((await markedOf(phone)).includes(pack), 'the language is marked placed');
    assert.equal((await phone.kernel.packs.status('qaa')).complete, true);
    await phone.restart();
    assert.deepEqual(await phone.kernel.packs.placeBundled(), [], 'nor on the start after');
    assert.equal(notesOf(phone).tag, 'v1');

    world.fixtures.publish('unfoldingWord', 'qaa_tn', 'v2');
    assert.ok((await phone.kernel.catalog.refresh()).ok);
    const updates = await phone.kernel.packs.updates();
    assert.deepEqual(
      updates.map((update) => [
        update.pack,
        update.resources.map((item) => [item.resource, item.available.tag]),
      ]),
      [[pack, [['qaa_tn', 'v2']]]],
      'the newer release is offered as an update',
    );
    const updated = await phone.kernel.packs.update(pack);
    assert.ok(updated.ok, updated.ok ? '' : updated.code);
    assert.deepEqual(
      notesOf(phone),
      { tag: 'v2', source: 'catalog' },
      'the update the reader asked for moves the notes',
    );
  },
);
