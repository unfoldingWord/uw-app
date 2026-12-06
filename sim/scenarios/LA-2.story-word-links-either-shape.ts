import assert from 'node:assert/strict';
import { admittedRows } from '@lib/burrito/flavors';
import { validate } from '@lib/burrito/validate';
import { languagePackId } from '@lib/domain/pack';
import { readBurrito } from '@lib/packs/tree';
import type { SimDevice } from '../device';
import { burritoRootOf, installFromCatalog } from '../install';
import { scenario } from '../scenario';

const storyWordLinks = 'qaa_obs-twl';
const embeddedArticle = 'ingredients/payload/kt/god.md';

async function shownWords(phone: SimDevice) {
  const shown = [];
  for (const number of [1, 2]) {
    const story = await phone.kernel.corpus.story(number, 'qaa');
    assert.ok(story !== undefined, `story ${number} opens`);
    shown.push(
      ...story.wordLinks.map((link) => ({
        story: number,
        frame: link.frame,
        words: link.words,
        article: link.article,
        title: link.title,
        resource: link.provenance.resource,
      })),
    );
  }
  return shown;
}

function installedTag(phone: SimDevice): string | undefined {
  return phone.kernel.packs
    .installed()
    .flatMap((pack) => pack.burritos)
    .find((burrito) => burrito.provenance.resource === storyWordLinks)?.provenance.tag;
}

export default scenario(
  'LA-2',
  'OBS word links install from the catalog in either shape, scoped to OBS with rc:// links or to Bible books with links into an embedded dictionary, and show the same words on the story frames',
  async (world) => {
    const before = world.device('before');
    await before.start();
    await installFromCatalog(before, [languagePackId('qaa')]);
    assert.equal(installedTag(before), 'v1', 'the old shape installs');
    const oldShape = await shownWords(before);
    assert.deepEqual(
      oldShape.map((shown) => [shown.story, shown.frame, shown.words, shown.article]),
      [
        [1, 1, 'God', 'tw/bible/kt/god'],
        [2, 1, 'love', 'tw/bible/kt/love'],
      ],
      'the old shape links each frame to its Words article',
    );
    assert.ok(
      oldShape.every((shown) => shown.title !== undefined),
      'each link shows the title of its article',
    );

    world.fixtures.publish('unfoldingWord', storyWordLinks, 'v2');

    const after = world.device('after');
    await after.start();
    await installFromCatalog(after, [languagePackId('qaa')]);
    assert.equal(installedTag(after), 'v2', 'the new shape installs from the catalog');
    assert.deepEqual(
      await shownWords(after),
      oldShape,
      'the new shape shows the same words on the same frames',
    );

    const files = after.adapters.files;
    const links = burritoRootOf(after, storyWordLinks);
    assert.ok(await files.exists(`${burritoRootOf(after, 'qaa_tw')}/${embeddedArticle}`));
    assert.equal(
      await files.exists(`${links}/${embeddedArticle}`),
      false,
      'the embedded dictionary is not stored a second time beside Words',
    );
    const whole = await readBurrito(files, links);
    assert.ok(whole.has(embeddedArticle), 'what leaves the phone is the burrito as it arrived');
    const report = validate(whole, { rows: admittedRows });
    assert.ok(report.ok, report.ok ? '' : report.message);
    assert.equal(report.row.id, 'storyHelps');

    await before.kernel.catalog.refresh();
    const updated = await before.kernel.packs.update(languagePackId('qaa'));
    assert.ok(updated.ok, updated.ok ? '' : updated.code);
    assert.equal(installedTag(before), 'v2', 'a phone holding the old shape updates to the new one');
    assert.deepEqual(await shownWords(before), oldShape, 'and still shows the same words');
  },
);
