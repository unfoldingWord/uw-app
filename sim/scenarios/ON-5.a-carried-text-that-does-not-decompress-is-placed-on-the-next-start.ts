import assert from 'node:assert/strict';
import { imagePackId, languagePackId } from '@lib/domain/pack';
import { parseReference } from '@lib/domain/reference';
import { stagingDirectory } from '@lib/packs/layout';
import { fixtureBundle } from '../bundled';
import { scenario } from '../scenario';
import { servicesOf } from '../services';

const pack = languagePackId('qaa');

const ruth = parseReference('RUT 1:16');

const codeForAnArchiveThatDoesNotDecompress = 'files.io';

export default scenario(
  'ON-5',
  'a carried text archive that does not decompress fails the language with its code, and the next start places it with no download',
  async (world) => {
    const bundled = await fixtureBundle('qaa');
    const text = bundled.archives.find((archive) => archive.resource === 'qaa_ult');
    assert.ok(text !== undefined);

    const phone = world.device('phone', { bundled });
    phone.adapters.bundled.failOpening(text.file, codeForAnArchiveThatDoesNotDecompress);
    await phone.start();
    phone.adapters.http.setOnline(false);
    const first = await phone.kernel.packs.placeBundled();
    assert.deepEqual(
      first.map((outcome) => (outcome.ok ? outcome.pack.pack : `${outcome.pack ?? ''} ${outcome.code}`)),
      [`${pack} files.io`, imagePackId],
      'the language fails with the code and the pictures still arrive',
    );
    assert.equal((await phone.kernel.packs.status('qaa')).failure, 'files.io', 'a screen can show it');
    assert.equal(
      phone.kernel.packs.installed().some((item) => item.pack === pack),
      false,
      'nothing of the language is left half placed',
    );
    assert.equal(
      await phone.adapters.files.exists(stagingDirectory),
      false,
      'no staged archive stays on the phone',
    );

    await phone.restart();
    phone.adapters.http.setOnline(false);
    const again = await phone.kernel.packs.placeBundled();
    assert.deepEqual(
      again.map((outcome) => (outcome.ok ? outcome.pack.pack : outcome.code)),
      [pack],
      'the next start places the language',
    );
    const placed = phone.kernel.packs.installed().find((item) => item.pack === pack);
    assert.equal(placed?.source, 'bundled');
    assert.ok(placed?.burritos.every((burrito) => burrito.source === 'bundled'));
    assert.deepEqual(phone.adapters.http.requests(), [], 'nothing was downloaded');
    assert.ok(ruth.ok);
    const passage = await phone.kernel.corpus.passage(ruth.reference, { language: 'qaa' });
    assert.ok((passage?.text.verses.length ?? 0) > 0, 'the text reads offline');
    const services = servicesOf(phone);
    const chosen = await services.onboarding.choose('qaa');
    assert.ok((await chosen.done).ok, 'choosing the language asks for nothing more');
    const card = await services.home.download();
    assert.equal(card.state, 'complete', 'Home shows the language ready offline');
    assert.deepEqual(phone.adapters.http.requests(), [], 'still nothing was downloaded');
    assert.deepEqual(await phone.kernel.packs.placeBundled(), [], 'and it is not placed again');
  },
);
