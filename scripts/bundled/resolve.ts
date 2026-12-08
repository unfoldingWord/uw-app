import { readArchive } from '@lib/burrito/archive';
import { buildBundle, type BuiltBundle } from '@sim/bundled';
import { reencodedPictures, type Reencoding } from '@sim/pictures';
import type { World } from '@sim/world';
import { storedArchive } from './carry';
import type { IngredientPin } from './content';
import { dayOf, lockOf, samePin, samePins, type BundledLock, type LockedArchive } from './lock';
import { allowlisted, serveImageSources, serveUrls, type ReadUrl } from './sources';

export type Resolution = {
  readonly today: () => Date;
  readonly committed: BundledLock | undefined;
  readonly reencoding: Reencoding;
  readonly seen?: Map<string, readonly IngredientPin[]>;
};

async function carriedBytes(
  bundle: BuiltBundle,
  archive: LockedArchive,
  reencoding: Reencoding,
): Promise<number> {
  const built = bundle.bytes.get(archive.file);
  const read = built === undefined ? undefined : readArchive(built);
  if (read === undefined || !read.ok) {
    throw new Error(`the bundle has no readable ${archive.file}`);
  }
  return storedArchive(await reencodedPictures(read.files, reencoding)).byteLength;
}

export async function resolveLock(
  world: World,
  language: string,
  read: ReadUrl,
  resolution: Resolution,
): Promise<BundledLock> {
  const guarded = allowlisted(read);
  const { reencoding } = resolution;
  const bundle = await buildBundle(world, language, {
    prepare: async (release) => {
      if (release.built === 'images') {
        await serveImageSources(world, guarded, release.archiveUrl);
      } else {
        await serveUrls(world, guarded, [release.archiveUrl]);
      }
    },
  });
  const fresh = lockOf(bundle, language, dayOf(resolution.today()), reencoding.recipe, resolution.seen);
  const kept = new Map((resolution.committed?.archives ?? []).map((archive) => [archive.file, archive]));
  const archives: LockedArchive[] = [];
  for (const archive of fresh.archives) {
    const locked = kept.get(archive.file);
    if (locked !== undefined && samePin(locked, archive)) {
      archives.push(locked);
    } else if (archive.reencoded === undefined) {
      archives.push(archive);
    } else {
      archives.push({ ...archive, bytes: await carriedBytes(bundle, archive, reencoding) });
    }
  }
  const settled = { ...fresh, archives };
  const { committed } = resolution;
  return committed !== undefined && samePins(committed, settled)
    ? { ...settled, resolved: committed.resolved }
    : settled;
}
