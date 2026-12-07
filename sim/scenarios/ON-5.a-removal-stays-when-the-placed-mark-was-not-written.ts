import assert from 'node:assert/strict';
import { imagePackId, languagePackId } from '@lib/domain/pack';
import { fixtureBundle } from '../bundled';
import { scenario } from '../scenario';

const pack = languagePackId('qaa');

export default scenario(
  'ON-5',
  'a carried language the leader removed stays removed even when the mark that it was placed could not be written',
  async (world) => {
    const phone = world.device('phone', { bundled: await fixtureBundle('qaa') });
    await phone.start();
    phone.adapters.http.setOnline(false);
    phone.adapters.db.failWrites(/INSERT OR IGNORE INTO bundled_packs/);
    const placed = await phone.kernel.packs.placeBundled();
    assert.ok(placed.every((outcome) => outcome.ok));
    assert.deepEqual(
      phone.kernel.journal
        .read()
        .flatMap((entry) =>
          entry.type === 'Failure' && entry.payload.context?.step === 'bundled' ? [entry.payload.code] : [],
        ).length,
      2,
      'each mark that could not be written is a failure in the journal',
    );
    phone.adapters.db.failWrites(false);

    assert.ok((await phone.kernel.packs.remove(pack)).ok);
    await phone.restart();
    phone.adapters.http.setOnline(false);
    assert.deepEqual(await phone.kernel.packs.placeBundled(), [], 'the removed language is not put back');
    assert.deepEqual(
      phone.kernel.packs.installed().map((item) => item.pack),
      [imagePackId],
    );
    await phone.restart();
    assert.deepEqual(await phone.kernel.packs.placeBundled(), [], 'nor on the start after');
  },
);
