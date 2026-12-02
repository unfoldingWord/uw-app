import { buildBundle } from '@sim/bundled';
import type { World } from '@sim/world';
import { dayOf, lockOf, samePins, type BundledLock } from './lock';
import { allowlisted, serveImageSources, serveUrls, type ReadUrl } from './sources';

export type Resolution = {
  readonly today: () => Date;
  readonly committed: BundledLock | undefined;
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
  const fresh = lockOf(bundle, language, dayOf(resolution.today()));
  const { committed } = resolution;
  return committed !== undefined && samePins(committed, fresh)
    ? { ...fresh, resolved: committed.resolved }
    : fresh;
}
