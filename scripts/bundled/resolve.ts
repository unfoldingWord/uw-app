import { buildBundle } from '@sim/bundled';
import type { World } from '@sim/world';
import type { IngredientPin } from './content';
import { dayOf, lockOf, samePin, samePins, type BundledLock } from './lock';
import { allowlisted, serveImageSources, serveUrls, type ReadUrl } from './sources';

export type Resolution = {
  readonly today: () => Date;
  readonly committed: BundledLock | undefined;
  readonly seen?: Map<string, readonly IngredientPin[]>;
};

export async function resolveLock(
  world: World,
  language: string,
  read: ReadUrl,
  resolution: Resolution,
): Promise<BundledLock> {
  const guarded = allowlisted(read);
  const bundle = await buildBundle(world, language, {
    prepare: async (release) => {
      if (release.built === 'images') {
        await serveImageSources(world, guarded, release.archiveUrl);
      } else {
        await serveUrls(world, guarded, [release.archiveUrl]);
      }
    },
  });
  const fresh = lockOf(bundle, language, dayOf(resolution.today()), resolution.seen);
  const { committed } = resolution;
  if (committed === undefined) {
    return fresh;
  }
  const kept = new Map(committed.archives.map((archive) => [archive.file, archive]));
  const archives = fresh.archives.map((archive) => {
    const locked = kept.get(archive.file);
    return locked !== undefined && samePin(locked, archive) ? locked : archive;
  });
  const settled = { ...fresh, archives };
  return samePins(committed, settled) ? { ...settled, resolved: committed.resolved } : settled;
}
