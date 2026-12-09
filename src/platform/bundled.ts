import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';
import type { Bundled } from '@lib/ports';
import type { ArchiveModule } from '@modules/uw-archive';
import { carriedArchives } from './bundled-archives';
import { createCarriedBundled, type CarriedArchive, type CarriedDevice } from './carried';

const decodedDirectoryName = 'uw-carried';

function quietly(work: () => void): void {
  try {
    work();
  } catch {
    return;
  }
}

function createCarriedDevice(archive: () => ArchiveModule): CarriedDevice {
  const decodedDirectory = new Directory(Paths.cache, decodedDirectoryName);
  quietly(() => {
    if (decodedDirectory.exists) {
      decodedDirectory.delete();
    }
  });
  return {
    async locate(module, again) {
      const asset = Asset.fromModule(module);
      if (again) {
        asset.downloaded = false;
        asset.localUri = null;
      }
      await asset.downloadAsync();
      return asset.localUri ?? undefined;
    },
    exists: (uri) => new File(uri).exists,
    discard: (uri) => {
      if (!uri.startsWith(Paths.cache.uri)) {
        return;
      }
      quietly(() => {
        const file = new File(uri);
        if (file.exists) {
          file.delete();
        }
      });
    },
    decodedUri: (file) => {
      decodedDirectory.create({ intermediates: true, idempotent: true });
      return new File(decodedDirectory, file).uri;
    },
    decompress: (from, to, maxBytes) => archive().decompress(from, to, maxBytes),
  };
}

export function createPlatformBundled(
  archive: () => ArchiveModule,
  carried: readonly CarriedArchive[] = carriedArchives,
): Bundled {
  return createCarriedBundled(carried, createCarriedDevice(archive));
}
