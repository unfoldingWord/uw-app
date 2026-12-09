import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildSettingsFindings,
  buildSettingsOf,
  deviceWorkflowFindings,
  easBuildFindings,
  postQuantumTables,
  readableNamesRule,
  sideloadedFlag,
  sideloadedProfiles,
} from './build-settings.ts';
import type { Check } from './check.ts';
import { introspect } from './introspect.ts';

const repositoryRoot = join(import.meta.dirname, '..', '..');

const deviceWorkflow = join(repositoryRoot, '.github', 'workflows', 'device.yml');

const check: Check = {
  name: 'build-settings',
  rule: 'Every Android release build that prebuild would configure runs R8 with class names kept, leaves resource shrinking off and leaves out the Bouncy Castle tables nothing loads; a sideloaded APK (every eas.json profile that builds a release APK, and the device CI) compresses its native libraries and its JavaScript bundle, and no other build does (decision 107)',
  run() {
    const store = introspect();
    const sideloaded = introspect({ [sideloadedFlag]: '1' });
    if (!store.ok || !sideloaded.ok) {
      return {
        status: 'fail',
        findings: [store, sideloaded].flatMap((item) => (item.ok ? [] : [item.finding])),
      };
    }
    const eas: unknown = JSON.parse(readFileSync(join(repositoryRoot, 'eas.json'), 'utf8'));
    const findings = [
      ...buildSettingsFindings(buildSettingsOf(store.config), buildSettingsOf(sideloaded.config)),
      ...easBuildFindings(eas),
      ...deviceWorkflowFindings(readFileSync(deviceWorkflow, 'utf8')),
    ];
    if (findings.length > 0) {
      return { status: 'fail', findings };
    }
    return {
      status: 'pass',
      summary: `Every release build: R8 on with ${readableNamesRule}, resource shrinking off, ${postQuantumTables} left out. With ${sideloadedFlag}=1 (eas.json ${sideloadedProfiles(eas).join(', ')}, and the device CI) native libraries and the JavaScript bundle are compressed; without it they are not. Not observed here: the Gradle build itself; device/ci/apk-report.sh prints what the built APK holds`,
    };
  },
};

export default check;
