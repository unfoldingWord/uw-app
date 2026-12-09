import { describe, expect, it } from 'vitest';
import {
  buildSettingsFindings,
  buildSettingsOf,
  bundleCompressionProperty,
  deviceWorkflowFindings,
  easBuildFindings,
  legacyPackagingProperty,
  minifyProperty,
  packagingExcludesProperty,
  postQuantumTables,
  readableNamesRule,
  shrinkResourcesProperty,
  sideloadedFlag,
  sideloadedProfiles,
} from './build-settings.ts';

function introspected(options: {
  compressed: boolean;
  minify?: string;
  shrinkResources?: string;
  excludes?: string | null;
  rules?: string | null;
}): unknown {
  return {
    plugins: [
      'expo-router',
      [
        'expo-build-properties',
        { android: options.rules === null ? {} : { extraProguardRules: options.rules ?? readableNamesRule } },
      ],
    ],
    _internal: {
      modResults: {
        android: {
          gradleProperties: [
            { type: 'comment', value: 'written by prebuild' },
            { type: 'property', key: minifyProperty, value: options.minify ?? 'true' },
            { type: 'property', key: shrinkResourcesProperty, value: options.shrinkResources ?? 'false' },
            ...(options.excludes === null
              ? []
              : [
                  {
                    type: 'property',
                    key: packagingExcludesProperty,
                    value: options.excludes ?? postQuantumTables,
                  },
                ]),
            { type: 'property', key: legacyPackagingProperty, value: String(options.compressed) },
            { type: 'property', key: bundleCompressionProperty, value: String(options.compressed) },
          ],
        },
      },
    },
  };
}

const store = buildSettingsOf(introspected({ compressed: false }));

const sideloaded = buildSettingsOf(introspected({ compressed: true }));

describe('buildSettingsOf', () => {
  it('reads the Gradle properties and the extra R8 rules prebuild would write', () => {
    expect(sideloaded.gradleProperties).toEqual({
      [minifyProperty]: 'true',
      [shrinkResourcesProperty]: 'false',
      [packagingExcludesProperty]: postQuantumTables,
      [legacyPackagingProperty]: 'true',
      [bundleCompressionProperty]: 'true',
    });
    expect(sideloaded.proguardRules).toEqual([readableNamesRule]);
    expect(buildSettingsOf({}).gradleProperties).toEqual({});
    expect(buildSettingsOf({}).proguardRules).toEqual([]);
  });
});

describe('buildSettingsFindings', () => {
  it('passes a store build that is not compressed and a sideloaded build that is', () => {
    expect(buildSettingsFindings(store, sideloaded)).toEqual([]);
  });

  it('fails when R8 is off', () => {
    const off = buildSettingsOf(introspected({ compressed: false, minify: 'false' }));
    const findings = buildSettingsFindings(off, sideloaded);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toContain(`${minifyProperty} is not true`);
  });

  it('fails when resource shrinking is turned on', () => {
    const shrinking = buildSettingsOf(introspected({ compressed: true, shrinkResources: 'true' }));
    const findings = buildSettingsFindings(store, shrinking);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toContain(`${shrinkResourcesProperty} is true`);
  });

  it('fails when the Bouncy Castle tables are packaged again', () => {
    const none = buildSettingsOf(introspected({ compressed: false, excludes: null }));
    const other = buildSettingsOf(introspected({ compressed: true, excludes: '/META-INF/LICENSE' }));
    expect(buildSettingsFindings(none, other)).toHaveLength(2);
    const among = buildSettingsOf(
      introspected({ compressed: true, excludes: `/META-INF/LICENSE, ${postQuantumTables}` }),
    );
    expect(buildSettingsFindings(store, among)).toEqual([]);
  });

  it('fails when R8 would rename classes', () => {
    const renamed = buildSettingsOf(introspected({ compressed: false, rules: null }));
    const findings = buildSettingsFindings(renamed, sideloaded);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toContain(readableNamesRule);
  });

  it('fails when a store build is compressed', () => {
    const findings = buildSettingsFindings(sideloaded, sideloaded);
    expect(findings).toHaveLength(2);
    expect(findings[0]).toContain(`without ${sideloadedFlag} sets ${legacyPackagingProperty}=true`);
    expect(findings[1]).toContain(`without ${sideloadedFlag} sets ${bundleCompressionProperty}=true`);
  });

  it('fails when a sideloaded build is not compressed', () => {
    const findings = buildSettingsFindings(store, store);
    expect(findings).toHaveLength(2);
    expect(findings[0]).toContain(`does not set ${legacyPackagingProperty}=true`);
    expect(findings[1]).toContain(`does not set ${bundleCompressionProperty}=true`);
  });
});

const profiles = {
  build: {
    base: { env: { EXPO_NO_TELEMETRY: '1' } },
    development: {
      extends: 'base',
      android: { buildType: 'apk', gradleCommand: ':app:assembleDebug' },
    },
    preview: { extends: 'base', env: { [sideloadedFlag]: '1' }, android: { buildType: 'apk' } },
    apk: { extends: 'preview', env: { [sideloadedFlag]: '1' } },
    production: { extends: 'base', distribution: 'store', android: { buildType: 'app-bundle' } },
  },
};

describe('easBuildFindings', () => {
  it('passes when exactly the release APK profiles set the flag', () => {
    expect(easBuildFindings(profiles)).toEqual([]);
    expect(sideloadedProfiles(profiles)).toEqual(['preview', 'apk']);
  });

  it('fails a release APK profile without the flag, inherited build type included', () => {
    const findings = easBuildFindings({
      build: {
        ...profiles.build,
        preview: { extends: 'base', android: { buildType: 'apk' } },
        apk: { extends: 'preview', env: { EXPO_NO_TELEMETRY: '1' } },
      },
    });
    expect(findings).toHaveLength(2);
    expect(findings[0]).toContain('profile preview builds a release APK');
    expect(findings[1]).toContain('profile apk builds a release APK');
  });

  it('fails a store, debug or base profile that sets the flag', () => {
    const findings = easBuildFindings({
      build: {
        ...profiles.build,
        development: {
          extends: 'base',
          env: { [sideloadedFlag]: '1' },
          android: { buildType: 'apk', gradleCommand: ':app:assembleDebug' },
        },
        production: {
          extends: 'base',
          distribution: 'store',
          env: { [sideloadedFlag]: '1' },
          android: { buildType: 'app-bundle' },
        },
      },
    });
    expect(findings).toHaveLength(2);
    expect(findings[0]).toContain('profile development sets');
    expect(findings[1]).toContain('profile production sets');
  });
});

describe('deviceWorkflowFindings', () => {
  it('passes a workflow whose environment sets the flag and fails one that does not', () => {
    expect(deviceWorkflowFindings(`    env:\n      ${sideloadedFlag}: '1'\n`)).toEqual([]);
    expect(deviceWorkflowFindings(`    env:\n      ${sideloadedFlag}: '0'\n`)).toHaveLength(1);
    expect(deviceWorkflowFindings('    env:\n      UW_LOCALE_GATE: drafts\n')).toHaveLength(1);
  });
});
