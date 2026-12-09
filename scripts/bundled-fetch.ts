import { existsSync, readFileSync } from 'node:fs';
import { fetchBytes } from './contract-live';
import { carryRecipe } from './bundled/carry';
import { fetchBundled } from './bundled/fetch';
import { carriedDirectory, lockPath, parseLock, platformModule, platformModulePath } from './bundled/lock';
import { recipeText, sharpReencoding } from './bundled/pictures';

const megabyte = 1_000_000;

function megabytes(bytes: number): string {
  return (bytes / megabyte).toFixed(2);
}

function seconds(ms: number): string {
  return (ms / 1000).toFixed(1);
}

async function main(): Promise<number> {
  if (!existsSync(lockPath)) {
    console.log(
      'bundled:fetch: FAIL, content/bundled.lock.json is missing, so this build would ship no content',
    );
    return 1;
  }
  const read = parseLock(readFileSync(lockPath, 'utf8'));
  if (!read.ok) {
    console.log(`bundled:fetch: FAIL, ${read.reason}`);
    return 1;
  }
  const { lock } = read;
  const expected = await platformModule(lock);
  if (!existsSync(platformModulePath) || readFileSync(platformModulePath, 'utf8') !== expected) {
    console.log(
      'bundled:fetch: FAIL, src/platform/bundled-archives.ts does not match the lock; run npm run bundled:lock',
    );
    return 1;
  }
  const started = Date.now();
  const reencoding = sharpReencoding();
  const report = await fetchBundled(lock, (url) => fetchBytes(url), carriedDirectory, reencoding);
  for (const archive of report.archives) {
    console.log(
      `  ${archive.file}: ${megabytes(archive.bytes)} MB carried, ${megabytes(archive.placed)} MB on the phone, ${archive.kept ? 'already present' : 'made'} in ${seconds(archive.ms)} s`,
    );
  }
  console.log(
    `bundled:fetch: pass, ${lock.archives.length} archives for ${lock.language}, ${megabytes(report.bytes)} MB carried (${carryRecipe}; pictures ${recipeText(reencoding.recipe)} by ${reencoding.encoder}) for ${megabytes(report.placed)} MB on the phone, verified by primary revision, upstream revisions, ingredients digest, metadata.json sections and the content contract before and after compression, and placed offline in the sim; ${report.written.length} made, ${report.kept.length} already present${report.removed.length > 0 ? `, ${report.removed.length} stale removed` : ''}, in ${seconds(Date.now() - started)} s`,
  );
  return 0;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.log(`bundled:fetch: FAIL, ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  },
);
