import assert from 'node:assert/strict';
import { imagePackId, languagePackId } from '@lib/domain/pack';
import { fixtureBundle } from '../bundled';
import type { SimDevice } from '../device';
import { scenario } from '../scenario';

const pack = languagePackId('qaa');

function resourcesOf(phone: SimDevice): string[] {
  const found = phone.kernel.packs.installed().find((item) => item.pack === pack);
  return (found?.burritos ?? []).map((burrito) => burrito.provenance.resource);
}

async function markedOf(phone: SimDevice): Promise<string[]> {
  const rows = await phone.adapters.db.all('SELECT pack FROM bundled_packs ORDER BY pack');
  return rows.map((row) => String(row.pack));
}

function lastCarriedReleases(phone: SimDevice): string[] {
  const started = phone.kernel.journal
    .read()
    .filter((entry) => entry.type === 'PackInstallStarted' && entry.payload.source === 'bundled')
    .at(-1);
  return started?.type === 'PackInstallStarted'
    ? started.payload.releases.map((release) => release.resource)
    : [];
}

export default scenario(
  'ON-5',
  'a carried helps or stories resource that does not arrive is reported missing, and the next start places only it before the language is marked placed',
  async (world) => {
    const bundled = await fixtureBundle('qaa');
    const notes = bundled.archives.find((archive) => archive.resource === 'qaa_tn');
    const original = notes === undefined ? undefined : bundled.bytes.get(notes.file);
    assert.ok(notes !== undefined && original !== undefined);
    const carried = bundled.archives
      .filter((archive) => archive.pack === pack)
      .map((archive) => archive.resource)
      .sort();

    const phone = world.device('phone', { bundled });
    phone.adapters.bundled.replace(notes.file, new Uint8Array([9]));
    await phone.start();
    phone.adapters.http.setOnline(false);
    const first = await phone.kernel.packs.placeBundled();
    assert.deepEqual(
      first.map((outcome) => (outcome.ok ? outcome.pack.pack : outcome.code)),
      [pack, imagePackId],
      'the text and the pictures arrive',
    );
    assert.ok(!resourcesOf(phone).includes('qaa_tn'));
    const partial = await phone.kernel.packs.status('qaa');
    assert.equal(partial.complete, false, 'a carried resource that did not arrive is not reported fine');
    assert.deepEqual(
      partial.missing.map((release) => release.resource),
      ['qaa_tn'],
    );
    assert.deepEqual(
      partial.failed.map((release) => release.resource),
      ['qaa_tn'],
      'the failure is state a screen can show',
    );
    assert.deepEqual(await markedOf(phone), [imagePackId], 'the language is not marked placed');

    await phone.restart();
    phone.adapters.http.setOnline(false);
    const broken = await phone.kernel.packs.placeBundled();
    assert.deepEqual(
      broken.map((outcome) => (outcome.ok ? 'placed' : outcome.pack)),
      [pack],
      'while the archive is still unreadable the next start tries it again',
    );
    assert.deepEqual(lastCarriedReleases(phone), ['qaa_tn'], 'only the missing archive is tried');
    assert.deepEqual(await markedOf(phone), [imagePackId]);
    assert.equal((await phone.kernel.packs.status('qaa')).complete, false);

    phone.adapters.bundled.replace(notes.file, original);
    await phone.restart();
    phone.adapters.http.setOnline(false);
    const mended = await phone.kernel.packs.placeBundled();
    assert.deepEqual(
      mended.map((outcome) => (outcome.ok ? outcome.pack.pack : outcome.code)),
      [pack],
    );
    assert.deepEqual(lastCarriedReleases(phone), ['qaa_tn']);
    assert.deepEqual([...resourcesOf(phone)].sort(), carried, 'the notes are in place beside the rest');
    assert.equal(
      phone.kernel.packs
        .installed()
        .find((item) => item.pack === pack)
        ?.burritos.find((burrito) => burrito.provenance.resource === 'qaa_tn')?.source,
      'bundled',
    );
    assert.deepEqual(phone.adapters.http.requests(), [], 'nothing was downloaded');
    assert.deepEqual(await markedOf(phone), [imagePackId, pack], 'only now is the language marked placed');
    const whole = await phone.kernel.packs.status('qaa');
    assert.equal(whole.complete, true);
    assert.deepEqual(whole.missing, []);
    assert.deepEqual(await phone.kernel.packs.placeBundled(), []);
    await phone.restart();
    assert.deepEqual(await phone.kernel.packs.placeBundled(), [], 'nor on the start after');

    const stories = bundled.archives.find((archive) => archive.resource === 'qaa_obs');
    const helps = bundled.archives.find((archive) => archive.resource === 'qaa_obs-tn');
    assert.ok(stories !== undefined && helps !== undefined);
    const flaky = world.device('flaky', { bundled });
    flaky.adapters.bundled.failOpening(stories.file, 'files.io');
    flaky.adapters.bundled.failOpening(helps.file, 'files.io');
    await flaky.start();
    flaky.adapters.http.setOnline(false);
    assert.ok((await flaky.kernel.packs.placeBundled()).every((outcome) => outcome.ok));
    assert.deepEqual(
      (await flaky.kernel.packs.status('qaa')).missing.map((release) => release.resource).sort(),
      ['qaa_obs', 'qaa_obs-tn'],
      'a story or helps archive that could not be opened is missing, not fine',
    );
    assert.deepEqual(await markedOf(flaky), [imagePackId]);
    await flaky.restart();
    flaky.adapters.http.setOnline(false);
    const retried = await flaky.kernel.packs.placeBundled();
    assert.deepEqual(
      retried.map((outcome) => (outcome.ok ? outcome.pack.pack : outcome.code)),
      [pack],
    );
    assert.deepEqual(lastCarriedReleases(flaky).sort(), ['qaa_obs', 'qaa_obs-tn']);
    assert.ok((await flaky.kernel.corpus.story(1, 'qaa'))?.frames.length, 'the stories read offline');
    assert.equal((await flaky.kernel.packs.status('qaa')).complete, true);
    assert.deepEqual(await markedOf(flaky), [imagePackId, pack]);
    assert.deepEqual(flaky.adapters.http.requests(), []);
  },
);
