import assert from 'node:assert/strict';
import { languagePackId } from '@lib/domain/pack';
import { fixtureBundle } from '../bundled';
import type { SimDevice } from '../device';
import { scenario } from '../scenario';

const pack = languagePackId('qaa');

function holds(phone: SimDevice): boolean {
  return phone.kernel.packs.installed().some((item) => item.pack === pack);
}

function downloadsOf(phone: SimDevice): number {
  return phone.adapters.http.requests().filter((request) => request.includes('/sb/')).length;
}

export default scenario(
  'ON-5',
  'a carried language removed while a request for it waits on placement stays removed',
  async (world) => {
    const bundled = await fixtureBundle('qaa');

    const phone = world.device('phone', { bundled });
    await phone.start();
    assert.ok((await phone.kernel.catalog.refresh()).ok);
    let removing: Promise<unknown> | undefined;
    const stop = phone.kernel.packs.onChange(() => {
      if (removing === undefined && holds(phone)) {
        removing = phone.kernel.packs.remove(pack);
      }
    });
    const placing = phone.kernel.packs.placeBundled();
    const asking = phone.kernel.packs.installFromCatalog(pack);
    await placing;
    await asking;
    const removed = await removing;
    stop();
    assert.deepEqual(removed, { ok: true, pack }, 'the removal succeeds');
    assert.ok(!holds(phone), 'the removed language does not come back');
    assert.equal(downloadsOf(phone), 0, 'nothing is downloaded for a language the leader removed');

    await phone.restart();
    assert.ok((await phone.kernel.catalog.refresh()).ok);
    const again = phone.kernel.packs.placeBundled();
    const asked = await phone.kernel.packs.installFromCatalog(pack);
    await again;
    assert.ok(asked.ok, 'a later request for the removed language is answered');
    assert.ok(holds(phone), 'and installs it from the catalog');
  },
);
