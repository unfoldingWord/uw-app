import { compareText } from '../order';
import { readCatalogReleases } from '../catalog/store';
import type { CatalogRelease } from '../catalog/types';
import { failureCodeOf, type FailureCode } from '../domain/failures';
import {
  languagePackId,
  packDirectory,
  packSources,
  packsDirectory,
  type PackId,
  type ResourceRow,
} from '../domain/pack';
import { refOf, resourceKey, type ReleaseRef } from '../domain/release';
import { defineModule } from '../module';
import type { BundledArchive, PickedFile } from '../ports';
import { carriedMissing, carriedRelease, type MissingRelease } from './carried';
import {
  bundledOffer,
  catalogOffer,
  catalogReplacements,
  createInstaller,
  resolveSource,
  type FailedRelease,
  type Resolved,
} from './install';
import { defaultReleases, missingReleases, optionalReleases, updatesOf } from './plan';
import { fromBundled, fromCatalog, fromFile, type PackPlan, type PackSource } from './source';
import {
  deleteInstalledPack,
  packTables,
  readBundledPacks,
  readInstalledPacks,
  writeBundledPack,
} from './store';
import { inboxDirectory, recoverPacks } from './layout';
import { removeIfPresent } from './tree';
import type {
  InstalledBurrito,
  InstalledPack,
  InstallOutcome,
  InstallProgress,
  PackUpdate,
  RemoveOutcome,
  ResourceUpdate,
  Storage,
} from './types';

export type LanguageStatus = {
  language: string;
  pack: PackId;
  installed: readonly InstalledBurrito[];
  missing: readonly MissingRelease[];
  updates: readonly ResourceUpdate[];
  failed: readonly FailedRelease[];
  failure: FailureCode | undefined;
  complete: boolean;
};

export type CatalogInstallOptions = { withRows?: readonly ResourceRow[] };

type ReplaceChoice = 'ask' | 'confirmed';

type PendingReplace = { source: PackSource; plan: PackPlan };

export type PacksApi = {
  install(source: PackSource, plan?: PackPlan): Promise<InstallOutcome>;
  importFile(external: string): Promise<InstallOutcome>;
  importPicked(): Promise<InstallOutcome | undefined>;
  confirmReplace(): Promise<InstallOutcome>;
  declineReplace(): Promise<void>;
  installFromCatalog(pack: PackId, options?: CatalogInstallOptions): Promise<InstallOutcome>;
  bundled(): readonly PackId[];
  placeBundled(): Promise<readonly InstallOutcome[]>;
  update(pack: PackId): Promise<InstallOutcome>;
  remove(pack: PackId): Promise<RemoveOutcome>;
  installed(): readonly InstalledPack[];
  installing(): readonly InstallProgress[];
  updates(): Promise<readonly PackUpdate[]>;
  status(language: string): Promise<LanguageStatus>;
  onChange(listener: () => void): () => void;
  storage(): Promise<Storage>;
  defaults(pack: PackId): Promise<readonly CatalogRelease[]>;
  optional(pack: PackId): Promise<readonly CatalogRelease[]>;
  installOptional(
    pack: PackId,
    release: Pick<CatalogRelease, 'publisher' | 'resource'>,
  ): Promise<InstallOutcome>;
};

function chosenOptional(
  releases: readonly CatalogRelease[],
  pack: PackId,
  current: InstalledPack | undefined,
  rows: readonly ResourceRow[],
): CatalogRelease[] {
  const present = new Set((current?.burritos ?? []).map((burrito) => burrito.provenance.resource));
  const chosen = new Map<string, CatalogRelease>();
  for (const release of optionalReleases(releases, pack)) {
    const wanted = release.row !== undefined && rows.includes(release.row);
    if (wanted && !present.has(release.resource) && !chosen.has(release.resource)) {
      chosen.set(release.resource, release);
    }
  }
  return [...chosen.values()];
}

export const packsModule = defineModule<PacksApi>({
  events: [
    'PackInstallStarted',
    'PackInstallProgressed',
    'PackInstalled',
    'PackFailed',
    'PackResourceFailed',
    'PackRemoved',
    'ImportReceived',
  ],
  owns: { tables: packTables, directories: [packsDirectory], keys: [] },
  create(context) {
    const { ports } = context;
    const installed = new Map<PackId, InstalledPack>();
    const progress = new Map<string, InstallProgress>();
    const failures = new Map<PackId, readonly FailedRelease[]>();
    const lastFailure = new Map<PackId, FailureCode>();
    const settled = new Set<PackId>();
    const removals = new Map<PackId, number>();
    const listeners = new Set<() => void>();
    const notify = (): void => {
      for (const listener of listeners) {
        listener();
      }
    };
    let queue: Promise<unknown> = Promise.resolve();
    let pending: PendingReplace | undefined;

    function serial<T>(work: () => Promise<T>): Promise<T> {
      const next = queue.then(work, work);
      queue = next.catch(() => undefined);
      return next;
    }

    const installer = createInstaller({
      ports,
      emit: context.emit,
      installed: () => installed,
      commit: (pack) => {
        installed.set(pack.pack, pack);
        notify();
      },
      failed: (pack, releases) => {
        const present = new Set(
          (installed.get(pack)?.burritos ?? []).map((burrito) => resourceKey(burrito.provenance)),
        );
        const kept = (failures.get(pack) ?? []).filter(
          (item) =>
            !present.has(resourceKey(item)) &&
            !releases.some((release) => resourceKey(release) === resourceKey(item)),
        );
        const next = [...kept, ...releases].filter((item) => !present.has(resourceKey(item)));
        if (next.length === 0) {
          failures.delete(pack);
        } else {
          failures.set(pack, next);
        }
      },
      progress,
    });

    const sortedPacks = (): InstalledPack[] =>
      [...installed.values()].sort((left, right) => compareText(left.pack, right.pack));

    let knownReleases: Promise<CatalogRelease[]> | undefined;
    const catalogReleases = (): Promise<CatalogRelease[]> => {
      const reading = knownReleases ?? readCatalogReleases(ports.db);
      knownReleases = reading;
      reading.catch(() => {
        if (knownReleases === reading) {
          knownReleases = undefined;
        }
      });
      return reading;
    };

    function noted(outcome: InstallOutcome): InstallOutcome {
      if (outcome.ok) {
        lastFailure.delete(outcome.pack.pack);
      } else if (outcome.pack !== undefined) {
        lastFailure.set(outcome.pack, outcome.code);
      }
      notify();
      return outcome;
    }

    async function installNow(
      source: PackSource,
      plan: PackPlan,
      replace: ReplaceChoice = 'ask',
    ): Promise<InstallOutcome> {
      const resolution = await resolveSource(ports, source, catalogReleases);
      if (!resolution.ok) {
        await context.emit({
          type: 'Failure',
          payload: { code: resolution.code, context: { step: source.kind } },
        });
        return noted({ ok: false, install: undefined, pack: plan.pack, code: resolution.code });
      }
      const asked = replace === 'ask' ? catalogReplacements(resolution.resolved, plan, installed) : undefined;
      if (asked !== undefined) {
        const code = 'pack.replace-unconfirmed';
        pending = { source, plan };
        await context.emit({
          type: 'Failure',
          payload: { code, context: { pack: asked.pack, step: source.kind } },
        });
        return noted({ ok: false, install: undefined, pack: asked.pack, code, replaces: asked.replaces });
      }
      return noted(await installer.prepare(resolution.resolved, plan));
    }

    async function discardPending(): Promise<void> {
      const kept = pending;
      pending = undefined;
      const asked = [...lastFailure].filter(([, code]) => code === 'pack.replace-unconfirmed');
      for (const [pack] of asked) {
        lastFailure.delete(pack);
      }
      if (asked.length > 0) {
        notify();
      }
      if (kept?.source.kind === 'file' && kept.source.path.startsWith(`${inboxDirectory}/`)) {
        await removeIfPresent(ports.files, inboxDirectory);
      }
    }

    function install(source: PackSource, plan: PackPlan = {}): Promise<InstallOutcome> {
      return serial(async () => {
        await discardPending();
        return installNow(source, plan);
      });
    }

    function confirmReplace(): Promise<InstallOutcome> {
      return serial(async () => {
        const chosen = pending;
        pending = undefined;
        if (chosen === undefined) {
          return { ok: false, install: undefined, pack: undefined, code: 'pack.empty-plan' };
        }
        try {
          return await installNow(chosen.source, chosen.plan, 'confirmed');
        } finally {
          pending = chosen;
          await discardPending();
        }
      });
    }

    function declineReplace(): Promise<void> {
      return serial(discardPending);
    }

    function importFile(external: string): Promise<InstallOutcome> {
      const path = `${inboxDirectory}/import.zip`;
      return serial(async () => {
        pending = undefined;
        try {
          await removeIfPresent(ports.files, inboxDirectory);
          await ports.files.mkdir(inboxDirectory);
          await ports.files.adopt(external, path);
        } catch (error) {
          const code = failureCodeOf(error);
          await context.emit({ type: 'Failure', payload: { code, context: { step: 'file' } } });
          return { ok: false, install: undefined, pack: undefined, code };
        }
        const outcome = await installNow(fromFile(path), {}).catch(async (error: unknown) => {
          await removeIfPresent(ports.files, inboxDirectory);
          throw error;
        });
        if (pending === undefined) {
          await removeIfPresent(ports.files, inboxDirectory);
        }
        return outcome;
      });
    }

    async function importPicked(): Promise<InstallOutcome | undefined> {
      let picked: PickedFile | undefined;
      try {
        picked = await ports.picker.pickArchive();
      } catch (error) {
        const code = failureCodeOf(error);
        await context.emit({ type: 'Failure', payload: { code, context: { step: 'file' } } });
        return { ok: false, install: undefined, pack: undefined, code };
      }
      return picked === undefined ? undefined : importFile(picked.uri);
    }

    function installFromCatalog(pack: PackId, options: CatalogInstallOptions = {}): Promise<InstallOutcome> {
      return serial(async () => {
        const current = installed.get(pack);
        const releases = await catalogReleases();
        const missing = [
          ...missingReleases(releases, pack, current),
          ...chosenOptional(releases, pack, current, options.withRows ?? []),
        ];
        if (missing.length === 0 && current !== undefined) {
          return { ok: true, install: undefined, pack: current };
        }
        return installNow(fromCatalog(missing), { pack });
      });
    }

    const bundledPacks = (): PackId[] => [
      ...new Set(ports.bundled.archives().map((archive) => archive.pack)),
    ];

    const carriedArchives = (pack: PackId): BundledArchive[] =>
      ports.bundled.archives().filter((archive) => archive.pack === pack);

    const carriedLacking = (pack: PackId): BundledArchive[] =>
      carriedMissing(carriedArchives(pack), installed.get(pack));

    async function markBundled(pack: PackId): Promise<void> {
      try {
        await ports.db.transaction((transaction) => writeBundledPack(transaction, pack));
        settled.add(pack);
      } catch (error) {
        await context.emit({
          type: 'Failure',
          payload: { code: failureCodeOf(error), context: { pack, step: 'bundled' } },
        });
      }
    }

    async function markIfWhole(pack: PackId): Promise<void> {
      if (installed.has(pack) && carriedLacking(pack).length === 0) {
        await markBundled(pack);
      }
    }

    function placeOne(pack: PackId): Promise<InstallOutcome | undefined> {
      return serial(async () => {
        if (settled.has(pack)) {
          return undefined;
        }
        const lacking = carriedLacking(pack);
        if (lacking.length === 0) {
          await markBundled(pack);
          return undefined;
        }
        const outcome = await installNow(fromBundled(lacking), { pack });
        await markIfWhole(pack);
        return outcome;
      });
    }

    async function placeAll(): Promise<InstallOutcome[]> {
      let placed: ReadonlySet<PackId>;
      try {
        placed = await readBundledPacks(ports.db);
        placed.forEach((pack) => settled.add(pack));
      } catch (error) {
        await context.emit({
          type: 'Failure',
          payload: { code: failureCodeOf(error), context: { step: 'bundled' } },
        });
        return [];
      }
      const outcomes: InstallOutcome[] = [];
      for (const pack of bundledPacks()) {
        if (placed.has(pack)) {
          continue;
        }
        const outcome = await placeOne(pack);
        if (outcome !== undefined) {
          outcomes.push(outcome);
        }
      }
      return outcomes;
    }

    let placing: Promise<readonly InstallOutcome[]> | undefined;

    function placeBundled(): Promise<readonly InstallOutcome[]> {
      if (placing !== undefined) {
        return placing;
      }
      const started = placeAll().finally(() => {
        placing = undefined;
      });
      placing = started;
      return started;
    }

    async function afterPlacing(pack: PackId, options: CatalogInstallOptions): Promise<InstallOutcome> {
      const removalsBefore = removals.get(pack) ?? 0;
      const outcomes = await placeBundled();
      const removedWhileWaiting = (removals.get(pack) ?? 0) !== removalsBefore;
      if (removedWhileWaiting && !installed.has(pack)) {
        const placed = outcomes.find((outcome) => outcome.ok && outcome.pack.pack === pack);
        if (placed !== undefined) {
          return placed;
        }
        await context.emit({ type: 'Failure', payload: { code: 'pack.not-found', context: { pack } } });
        return { ok: false, install: undefined, pack, code: 'pack.not-found' };
      }
      return installFromCatalog(pack, options);
    }

    function installCarriedOrFromCatalog(
      pack: PackId,
      options: CatalogInstallOptions = {},
    ): Promise<InstallOutcome> {
      const carriedAndPlacing =
        placing !== undefined && !installed.has(pack) && bundledPacks().includes(pack);
      return carriedAndPlacing ? afterPlacing(pack, options) : installFromCatalog(pack, options);
    }

    async function updates(): Promise<readonly PackUpdate[]> {
      return updatesOf(await catalogReleases(), [...installed.values()]);
    }

    function update(pack: PackId): Promise<InstallOutcome> {
      return serial(async () => {
        const releases = await catalogReleases();
        const found = updatesOf(releases, [...installed.values()]).find((item) => item.pack === pack);
        const chosen = (found?.resources ?? []).flatMap(
          (item) =>
            releases.find(
              (release) =>
                release.publisher === item.publisher &&
                release.resource === item.resource &&
                release.tag === item.available.tag,
            ) ?? [],
        );
        return installNow(fromCatalog(chosen), { pack });
      });
    }

    function remove(pack: PackId): Promise<RemoveOutcome> {
      return serial(async () => {
        if (!installed.has(pack)) {
          await context.emit({ type: 'Failure', payload: { code: 'pack.not-found', context: { pack } } });
          return { ok: false, pack, code: 'pack.not-found' };
        }
        await context.emit({ type: 'PackRemoved', payload: { pack } });
        removals.set(pack, (removals.get(pack) ?? 0) + 1);
        installed.delete(pack);
        failures.delete(pack);
        lastFailure.delete(pack);
        notify();
        const carried = bundledPacks().includes(pack);
        try {
          await ports.db.transaction(async (transaction) => {
            await deleteInstalledPack(transaction, pack);
            if (carried) {
              await writeBundledPack(transaction, pack);
            }
          });
          if (carried) {
            settled.add(pack);
          }
          await ports.files.remove(packDirectory(pack));
          return { ok: true, pack };
        } catch (error) {
          const code = failureCodeOf(error);
          await context.emit({ type: 'Failure', payload: { code, context: { pack } } });
          return { ok: false, pack, code };
        }
      });
    }

    async function status(language: string): Promise<LanguageStatus> {
      const pack = languagePackId(language);
      const releases = await catalogReleases();
      const current = installed.get(pack);
      const catalogMissing = missingReleases(releases, pack, current);
      const listed = new Set(catalogMissing.map(resourceKey));
      const carried =
        current === undefined || settled.has(pack)
          ? []
          : carriedLacking(pack)
              .filter((archive) => !listed.has(resourceKey(archive)))
              .map(carriedRelease);
      const missing: MissingRelease[] = [...catalogMissing, ...carried];
      const found = updatesOf(releases, current === undefined ? [] : [current])[0];
      const burritos = current?.burritos ?? [];
      const missingKeys = new Set(missing.map(resourceKey));
      return {
        language,
        pack,
        installed: burritos,
        missing,
        updates: found?.resources ?? [],
        failed: (failures.get(pack) ?? []).filter((item) => missingKeys.has(resourceKey(item))),
        failure: lastFailure.get(pack),
        complete: burritos.length > 0 && missing.length === 0,
      };
    }

    async function storage(): Promise<Storage> {
      const packs = sortedPacks().map((pack) => ({
        pack: pack.pack,
        kind: pack.kind,
        language: pack.language,
        bytes: pack.bytes,
        sources: packSources.filter((source) => pack.burritos.some((burrito) => burrito.source === source)),
      }));
      return {
        packs,
        used: packs.reduce((sum, pack) => sum + pack.bytes, 0),
        freeSpace: await ports.files.freeSpace(),
      };
    }

    return {
      api: {
        install,
        importFile,
        importPicked,
        confirmReplace,
        declineReplace,
        installFromCatalog: installCarriedOrFromCatalog,
        bundled: bundledPacks,
        placeBundled,
        update,
        remove,
        installed: sortedPacks,
        installing: () => [...progress.values()].map((item) => ({ ...item })),
        updates,
        status,
        onChange(listener) {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
        storage,
        defaults: async (pack) => defaultReleases(await catalogReleases(), pack),
        optional: async (pack) => optionalReleases(await catalogReleases(), pack),
        installOptional: (pack, wanted) =>
          serial(async () => {
            const chosen = optionalReleases(await catalogReleases(), pack).filter(
              (release) => resourceKey(release) === resourceKey(wanted),
            );
            return installNow(fromCatalog(chosen), { pack });
          }),
      },
      observe(entry) {
        if (entry.type === 'CatalogRefreshed') {
          knownReleases = undefined;
        }
      },
      async start() {
        let roots: readonly string[] | undefined;
        try {
          for (const pack of await readInstalledPacks(ports.db)) {
            installed.set(pack.pack, pack);
          }
          roots = [...installed.values()].flatMap((pack) => pack.burritos.map((burrito) => burrito.root));
        } catch {
          roots = undefined;
        }
        try {
          (await readBundledPacks(ports.db)).forEach((pack) => settled.add(pack));
        } catch {
          settled.clear();
        }
        try {
          await recoverPacks(ports.files, roots);
        } catch {
          return;
        }
      },
      snapshot: () => ({
        installed: sortedPacks().map((pack) => ({
          pack: pack.pack,
          kind: pack.kind,
          language: pack.language ?? null,
          source: pack.source,
          bytes: pack.bytes,
          burritos: pack.burritos.map((burrito) => ({
            publisher: burrito.provenance.publisher,
            resource: burrito.provenance.resource,
            tag: burrito.provenance.tag,
            row: burrito.row,
            source: burrito.source,
            bytes: burrito.bytes,
          })),
        })),
        installing: [...progress.values()].map((item) => ({ ...item })),
        failed: [...failures.entries()]
          .sort(([left], [right]) => compareText(left, right))
          .map(([pack, releases]) => ({ pack, releases: releases.map((item) => ({ ...item })) })),
      }),
      redo: {
        PackInstallStarted: async (event) => {
          const known = await catalogReleases().catch(() => []);
          const choiceOf = (ref: ReleaseRef) =>
            known.find(
              (release) =>
                release.pack === event.payload.pack &&
                resourceKey(release) === resourceKey(ref) &&
                release.tag === ref.tag,
            ) ?? refOf(ref);
          const carried = ports.bundled.archives();
          const offerOf = (ref: ReleaseRef) => {
            const archive = carried.find(
              (item) =>
                item.pack === event.payload.pack &&
                resourceKey(item) === resourceKey(ref) &&
                item.tag === ref.tag,
            );
            return event.payload.source === 'bundled' && archive !== undefined
              ? bundledOffer(ports, archive)
              : catalogOffer(ports, choiceOf(ref));
          };
          const resolved: Resolved = {
            kind: event.payload.source,
            offers: event.payload.releases.map(offerOf),
            announce: false,
            replayed: true,
          };
          const outcome = await serial(() => installer.prepare(resolved, { pack: event.payload.pack }));
          if (outcome.ok && event.payload.source === 'bundled') {
            await markIfWhole(event.payload.pack);
          }
        },
        PackRemoved: async (event) => {
          await remove(event.payload.pack);
        },
      },
    };
  },
});
