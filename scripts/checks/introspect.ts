import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { sideloadedFlag } from './build-settings.ts';
import { installerFlag } from './permissions.ts';

const repositoryRoot = join(import.meta.dirname, '..', '..');

const buildFlags: readonly string[] = [installerFlag, sideloadedFlag];

export type BuildFlags = Readonly<Record<string, string>>;

export type Introspected = { ok: true; config: unknown } | { ok: false; finding: string };

const introspections = new Map<string, Introspected>();

function run(flags: BuildFlags): Introspected {
  const env: NodeJS.ProcessEnv = Object.fromEntries(
    Object.entries({ ...process.env, EXPO_OFFLINE: '1', CI: '1', EXPO_NO_TELEMETRY: '1' }).filter(
      ([name]) => !buildFlags.includes(name),
    ),
  );
  const result = spawnSync(
    join(repositoryRoot, 'node_modules', '.bin', 'expo'),
    ['config', '--type', 'introspect', '--json'],
    {
      cwd: repositoryRoot,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      env: { ...env, ...flags },
    },
  );
  if (result.status !== 0) {
    return { ok: false, finding: `expo config --type introspect failed: ${result.stderr.trim()}` };
  }
  return { ok: true, config: JSON.parse(result.stdout) };
}

export function introspect(flags: BuildFlags = {}): Introspected {
  const key = JSON.stringify(Object.entries(flags).sort());
  const known = introspections.get(key);
  if (known !== undefined) {
    return known;
  }
  const introspected = run(flags);
  introspections.set(key, introspected);
  return introspected;
}
