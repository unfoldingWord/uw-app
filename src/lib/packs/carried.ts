import type { ResourceRow } from '../domain/pack';
import { archiveUrlOf, resourceKey, type Release } from '../domain/release';
import type { BundledArchive } from '../ports';
import type { InstalledPack } from './types';

export type MissingRelease = Release & { row: ResourceRow | undefined };

export function carriedMissing(
  archives: readonly BundledArchive[],
  pack: InstalledPack | undefined,
): BundledArchive[] {
  const present = new Set((pack?.burritos ?? []).map((burrito) => resourceKey(burrito.provenance)));
  return archives.filter((archive) => !present.has(resourceKey(archive)));
}

export function carriedRelease(archive: BundledArchive): MissingRelease {
  return {
    publisher: archive.publisher,
    resource: archive.resource,
    language: archive.language,
    tag: archive.tag,
    commit: archive.commit,
    title: archive.title,
    subject: archive.subject,
    published: archive.published,
    archiveUrl: archiveUrlOf(archive),
    row: archive.row,
  };
}
