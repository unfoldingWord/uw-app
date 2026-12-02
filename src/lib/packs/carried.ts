import { compareText } from '../order';
import type { ResourceRow } from '../domain/pack';
import { archiveUrlOf, resourceKey, type Release } from '../domain/release';
import type { BundledArchive } from '../ports';
import type { InstalledPack } from './types';

export type MissingRelease = Release & { row: ResourceRow | undefined };

const digitRuns = /(\d+)/;

function compareNumbers(left: string, right: string): number {
  const leftDigits = left.replace(/^0+/, '');
  const rightDigits = right.replace(/^0+/, '');
  return leftDigits.length - rightDigits.length || compareText(leftDigits, rightDigits);
}

export function compareTags(left: string, right: string): number {
  const leftRuns = left.split(digitRuns);
  const rightRuns = right.split(digitRuns);
  const length = Math.max(leftRuns.length, rightRuns.length);
  for (let index = 0; index < length; index += 1) {
    const leftRun = leftRuns[index] ?? '';
    const rightRun = rightRuns[index] ?? '';
    const order = index % 2 === 1 ? compareNumbers(leftRun, rightRun) : compareText(leftRun, rightRun);
    if (order !== 0) {
      return Math.sign(order);
    }
  }
  return 0;
}

export function carriedMissing(
  archives: readonly BundledArchive[],
  pack: InstalledPack | undefined,
): BundledArchive[] {
  return archives.filter((archive) => {
    const present = pack?.burritos.find(
      (burrito) => resourceKey(burrito.provenance) === resourceKey(archive),
    );
    return present === undefined || compareTags(present.provenance.tag, archive.tag) < 0;
  });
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
