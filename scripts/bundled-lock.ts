import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createWorld } from '@sim/world';
import { fetchBytes, fetchLiveCatalog } from './contract-live';
import { carriedNameOf, opened } from './bundled/carry';
import type { IngredientPin } from './bundled/content';
import {
  carriedDirectory,
  driftOf,
  ingredientsIn,
  lockPath,
  lockText,
  parseLock,
  platformModule,
  platformModulePath,
  samePins,
  type BundledLock,
  type IngredientLists,
} from './bundled/lock';
import { recipeText, sharpReencoding } from './bundled/pictures';
import { resolveLock } from './bundled/resolve';

const languagesListUrl = 'https://git.door43.org/api/v1/catalog/list/languages?stage=prod&topic=tc-ready';

const megabyte = 1_000_000;

function languageArgument(): string {
  const index = process.argv.indexOf('--language');
  return index === -1 ? 'en' : (process.argv[index + 1] ?? 'en');
}

function committedLock(): BundledLock | undefined {
  if (!existsSync(lockPath)) {
    return undefined;
  }
  const read = parseLock(readFileSync(lockPath, 'utf8'));
  return read.ok ? read.lock : undefined;
}

function carriedIngredients(carried: Uint8Array): readonly IngredientPin[] | undefined {
  try {
    return ingredientsIn(opened(carried));
  } catch {
    return undefined;
  }
}

function fetchedIngredients(lock: BundledLock | undefined): IngredientLists {
  const found = new Map<string, readonly IngredientPin[]>();
  for (const archive of (lock?.archives ?? []).filter((item) => item.reencoded === undefined)) {
    const path = join(carriedDirectory, carriedNameOf(archive.file));
    const ingredients = existsSync(path) ? carriedIngredients(readFileSync(path)) : undefined;
    if (ingredients !== undefined) {
      found.set(archive.file, ingredients);
    }
  }
  return found;
}

async function main(): Promise<number> {
  const language = languageArgument();
  const catalog = await fetchLiveCatalog();
  if (!catalog.ok) {
    console.log(`bundled:lock: FAIL, the Door43 catalog did not load: ${catalog.reason}`);
    return 1;
  }
  const world = createWorld();
  for (const page of catalog.pages) {
    world.network.serve(page.url, { body: page.body, headers: page.headers });
  }
  world.network.serve(languagesListUrl, {
    body: await fetchBytes(languagesListUrl),
    headers: { 'content-type': 'application/json' },
  });
  const committed = committedLock();
  const seen = new Map<string, readonly IngredientPin[]>();
  const lock = await resolveLock(world, language, (url) => fetchBytes(url), {
    today: () => new Date(),
    committed,
    reencoding: sharpReencoding(),
    seen,
  });
  const unchanged = committed !== undefined && samePins(committed, lock);
  const drift = driftOf(committed, lock, { locked: fetchedIngredients(committed), found: seen });
  writeFileSync(lockPath, await lockText(lock));
  writeFileSync(platformModulePath, await platformModule(lock));
  let total = 0;
  for (const archive of lock.archives) {
    total += archive.bytes;
    console.log(
      `  ${archive.file}: ${archive.publisher}/${archive.resource} ${archive.tag}, ${archive.content.ingredients} ingredients, about ${(archive.bytes / megabyte).toFixed(1)} MB on the phone${archive.reencoded === undefined ? '' : `, pictures re-encoded as ${recipeText(archive.reencoded)}`}`,
    );
  }
  for (const line of drift) {
    console.log(`  drift: ${line}`);
  }
  console.log(
    `bundled:lock: pinned ${lock.archives.length} archives for ${language} by primary revision, upstream revisions, ingredients digest and metadata.json sections, about ${(total / megabyte).toFixed(1)} MB on the phone (npm run bundled:fetch reports what a build carries), resolved ${lock.resolved}${unchanged ? ', content unchanged since then' : `, ${drift.length} changed`}`,
  );
  return 0;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.log(`bundled:lock: FAIL, ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  },
);
