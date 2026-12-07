import assert from 'node:assert/strict';
import { languagePackId } from '@lib/domain/pack';
import { fixtureBundle } from '../bundled';
import type { SimDevice } from '../device';
import { scenario } from '../scenario';

const pack = languagePackId('qaa');

function rowsOf(phone: SimDevice): string[] {
  const found = phone.kernel.packs.installed().find((item) => item.pack === pack);
  return (found?.burritos ?? []).map((burrito) => burrito.row);
}

export default scenario(
  'ON-5',
  'a reader asks for formation while the carried language is still being placed, and formation is installed beside it or the request fails honestly offline',
  async (world) => {
    const bundled = await fixtureBundle('qaa');

    const phone = world.device('phone', { bundled });
    await phone.start();
    assert.ok((await phone.kernel.catalog.refresh()).ok);
    const placing = phone.kernel.packs.placeBundled();
    const asked = await phone.kernel.packs.installFromCatalog(pack, { withRows: ['formation'] });
    await placing;
    assert.ok(asked.ok, asked.ok ? '' : asked.code);
    assert.ok(rowsOf(phone).includes('formation'), 'the formation the reader asked for is on the phone');
    assert.ok(rowsOf(phone).includes('text'), 'beside the carried text');
    assert.equal((await phone.kernel.packs.status('qaa')).complete, true);

    const away = world.device('away', { bundled });
    await away.start();
    assert.ok((await away.kernel.catalog.refresh()).ok);
    away.adapters.http.setOnline(false);
    const placingAway = away.kernel.packs.placeBundled();
    const askedAway = await away.kernel.packs.installFromCatalog(pack, { withRows: ['formation'] });
    const placed = await placingAway;
    assert.ok(
      placed.every((outcome) => outcome.ok),
      'the carried content is placed with no connection',
    );
    assert.equal(askedAway.ok, false, 'formation that did not arrive is not reported installed');
    assert.ok(!rowsOf(away).includes('formation'));
    assert.ok(rowsOf(away).includes('text'), 'the carried language still reads');
  },
);
