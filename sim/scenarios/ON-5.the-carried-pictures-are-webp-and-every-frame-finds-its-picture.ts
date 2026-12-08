import assert from 'node:assert/strict';
import { admittedRows, mimeTypes } from '@lib/burrito/flavors';
import { fromUtf8, metadataPath } from '@lib/burrito/files';
import type { BurritoMetadata } from '@lib/burrito/metadata';
import { validate } from '@lib/burrito/validate';
import type { Frame } from '@lib/corpus/types';
import { imagePackId, languagePackId } from '@lib/domain/pack';
import { readBurrito } from '@lib/packs/tree';
import { fixtureBundle } from '../bundled';
import type { SimDevice } from '../device';
import { burritoRootOf, installFromCatalog } from '../install';
import { fixtureReencoding, reencodedOf } from '../pictures';
import { scenario } from '../scenario';
import { servicesOf } from '../services';

const picturesDirectory = 'ingredients/images/';

function imagePackRoot(device: SimDevice): string {
  const [burrito] = device.kernel.packs.installed().find((pack) => pack.pack === imagePackId)?.burritos ?? [];
  assert.ok(burrito !== undefined, `${device.name} has an Image Pack`);
  return burrito.root;
}

async function citedFrames(device: SimDevice, language: string): Promise<Frame[]> {
  const frames: Frame[] = [];
  for (const entry of await device.kernel.corpus.contents(language).then((contents) => contents.stories)) {
    const story = await device.kernel.corpus.story(entry.number, language);
    frames.push(...(story?.frames ?? []).filter((frame) => frame.imageName !== undefined));
  }
  return frames;
}

export default scenario(
  'ON-5',
  'the story pictures the app carries are WebP re-encodings that every frame still finds offline, a language picture of its own still wins, and a JPEG pack from the catalog still shows',
  async (world) => {
    const phone = world.device('phone', { bundled: await fixtureBundle('qaa') });
    await phone.start();
    phone.adapters.http.setOnline(false);
    assert.ok((await phone.kernel.packs.placeBundled()).every((outcome) => outcome.ok));

    const carriedRoot = imagePackRoot(phone);
    const carried = await readBurrito(phone.adapters.files, carriedRoot);
    const report = validate(carried, { rows: admittedRows });
    assert.ok(report.ok, report.ok ? '' : report.message);
    assert.equal(report.row.id, 'images', 'the carried pictures pass the same validator as a built pack');
    const metadata = JSON.parse(fromUtf8(carried.get(metadataPath) ?? new Uint8Array())) as BurritoMetadata;
    const pictures = Object.entries(metadata.ingredients).filter(([path]) =>
      path.startsWith(picturesDirectory),
    );
    assert.ok(pictures.length > 0);
    assert.ok(
      pictures.every(([path, entry]) => path.endsWith('.webp') && entry.mimeType === mimeTypes.webp),
      'every carried picture is a WebP ingredient named as one',
    );
    const reencoded = reencodedOf(carried);
    assert.deepEqual(
      reencoded && [reencoded.from, reencoded.format, reencoded.quality, reencoded.effort],
      [mimeTypes.jpeg, 'webp', fixtureReencoding.recipe.quality, fixtureReencoding.recipe.effort],
      'the burrito says its pictures are re-encodings of JPEG pictures, and by which recipe',
    );
    assert.equal(reencoded?.source.ingredients, pictures.length + 1, 'and of how many source ingredients');
    assert.match(reencoded?.source.digest ?? '', /^[0-9a-f]{64}$/);
    const [imageBurrito] =
      phone.kernel.packs.installed().find((pack) => pack.pack === imagePackId)?.burritos ?? [];
    assert.deepEqual(
      [imageBurrito?.provenance.publisher, imageBurrito?.provenance.resource, imageBurrito?.provenance.tag],
      ['unfoldingWord', 'en_obs', 'v9'],
      'with the provenance of the release the pictures came from',
    );
    assert.match(imageBurrito?.provenance.licence ?? '', /CC BY-SA 4\.0/);

    const story = await phone.kernel.corpus.story(1, 'qaa');
    const [first, second] = story?.frames ?? [];
    assert.equal(first?.imageName, 'obs-en-01-01.jpg');
    assert.equal(
      first?.image?.path,
      `${burritoRootOf(phone, 'qaa_obs')}/${picturesDirectory}obs-en-01-01.jpg`,
      'frame 1 shows the picture the language carries itself, not the carried pack',
    );
    assert.equal(second?.imageName, 'obs-en-01-02.jpg', 'the story still cites the JPEG name');
    assert.equal(
      second?.image?.path,
      `${carriedRoot}/${picturesDirectory}obs-en-01-02.webp`,
      'frame 2 finds the carried WebP by its name without the extension',
    );
    assert.equal(second?.image?.provenance.resource, 'en_obs');
    const cited = await citedFrames(phone, 'qaa');
    assert.ok(cited.length > 1);
    for (const frame of cited) {
      const uri = phone.kernel.media.uriOf(frame.image?.path ?? '');
      assert.ok(uri !== undefined, `${frame.imageName ?? ''} is a file on the phone a screen can show`);
    }
    assert.equal(servicesOf(phone).formation.pictures(), 'on-phone');
    assert.deepEqual(phone.adapters.http.requests(), [], 'nothing was downloaded');

    const downloader = world.device('downloader');
    await downloader.start();
    await installFromCatalog(downloader, [languagePackId('qab'), imagePackId]);
    const builtRoot = imagePackRoot(downloader);
    const built = await citedFrames(downloader, 'qab');
    assert.ok(built.length > 0);
    assert.ok(
      built.every(
        (frame) => frame.image?.path === `${builtRoot}/${picturesDirectory}${frame.imageName ?? ''}`,
      ),
      'a pack built on the phone from the catalog is JPEG and still shows every picture',
    );
    assert.equal(reencodedOf(await readBurrito(downloader.adapters.files, builtRoot)), undefined);

    phone.adapters.http.setOnline(true);
    const removed = await phone.kernel.packs.remove(imagePackId);
    assert.ok(removed.ok, removed.ok ? '' : removed.code);
    assert.equal((await phone.kernel.corpus.story(1, 'qaa'))?.frames[1]?.image, undefined);
    await installFromCatalog(phone, [imagePackId]);
    const again = await phone.kernel.corpus.story(1, 'qaa');
    assert.equal(
      again?.frames[1]?.image?.path,
      `${imagePackRoot(phone)}/${picturesDirectory}obs-en-01-02.jpg`,
      'the JPEG pack from the catalog takes the place of the carried WebP pack',
    );
    assert.equal(
      again?.frames[0]?.image?.path,
      `${burritoRootOf(phone, 'qaa_obs')}/${picturesDirectory}obs-en-01-01.jpg`,
      'and the language picture still wins',
    );
    await phone.restart();
    assert.deepEqual(await phone.kernel.packs.placeBundled(), [], 'the carried pack is not put back over it');
  },
);
