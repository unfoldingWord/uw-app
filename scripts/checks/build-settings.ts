import { easProfilesOf, resolveProfile } from './eas-profiles.ts';

export const sideloadedFlag = 'UW_ANDROID_SIDELOADED_APK';

const buildPropertiesPlugin = 'expo-build-properties';

export const minifyProperty = 'android.enableMinifyInReleaseBuilds';

export const shrinkResourcesProperty = 'android.enableShrinkResourcesInReleaseBuilds';

export const packagingExcludesProperty = 'android.packagingOptions.excludes';

export const legacyPackagingProperty = 'expo.useLegacyPackaging';

export const bundleCompressionProperty = 'android.enableBundleCompression';

export const postQuantumTables = '/org/bouncycastle/pqc/**';

export const readableNamesRule = '-dontobfuscate';

export type BuildSettings = {
  gradleProperties: Readonly<Record<string, string>>;
  proguardRules: readonly string[];
};

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function pluginOptions(introspected: unknown): Record<string, unknown> {
  const entry = list(record(introspected).plugins).find(
    (plugin) => Array.isArray(plugin) && plugin[0] === buildPropertiesPlugin,
  );
  return record(list(entry)[1]);
}

export function buildSettingsOf(introspected: unknown): BuildSettings {
  const android = record(record(record(record(introspected)._internal).modResults).android);
  const gradleProperties: Record<string, string> = {};
  for (const item of list(android.gradleProperties)) {
    const property = record(item);
    if (property.type === 'property' && typeof property.key === 'string') {
      gradleProperties[property.key] = String(property.value);
    }
  }
  const rules = record(pluginOptions(introspected).android).extraProguardRules;
  return {
    gradleProperties,
    proguardRules:
      typeof rules === 'string'
        ? rules
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter((line) => line !== '')
        : [],
  };
}

function everyBuildFindings(build: string, settings: BuildSettings): string[] {
  const findings: string[] = [];
  const properties = settings.gradleProperties;
  if (properties[minifyProperty] !== 'true') {
    findings.push(
      `${build}: ${minifyProperty} is not true, so R8 does not remove unused Java and Kotlin code from a release build (decision 107)`,
    );
  }
  if (properties[shrinkResourcesProperty] === 'true') {
    findings.push(
      `${build}: ${shrinkResourcesProperty} is true; the carried archives and the fonts are found in res/raw by name at run time, so resource shrinking stays off until a build proves it keeps them (decision 107)`,
    );
  }
  const excluded = (properties[packagingExcludesProperty] ?? '').split(',').map((item) => item.trim());
  if (!excluded.includes(postQuantumTables)) {
    findings.push(
      `${build}: ${packagingExcludesProperty} does not list ${postQuantumTables}, so the Bouncy Castle tables nothing loads are packaged again`,
    );
  }
  if (!settings.proguardRules.includes(readableNamesRule)) {
    findings.push(
      `${build}: the ${buildPropertiesPlugin} extraProguardRules lack ${readableNamesRule}, so R8 renames classes and a stack trace cannot be read without that build's mapping file`,
    );
  }
  return findings;
}

export function buildSettingsFindings(store: BuildSettings, sideloaded: BuildSettings): string[] {
  const findings = [
    ...everyBuildFindings(`a build without ${sideloadedFlag}`, store),
    ...everyBuildFindings(`a build with ${sideloadedFlag}=1`, sideloaded),
  ];
  for (const property of [legacyPackagingProperty, bundleCompressionProperty]) {
    if (store.gradleProperties[property] === 'true') {
      findings.push(
        `a build without ${sideloadedFlag} sets ${property}=true; only a sideloaded APK is compressed, because Google Play compresses its own delivery`,
      );
    }
    if (sideloaded.gradleProperties[property] !== 'true') {
      findings.push(
        `a build with ${sideloadedFlag}=1 does not set ${property}=true, so the sideloaded APK is not compressed`,
      );
    }
  }
  return findings;
}

const debugCommand = /Debug$/;

function buildsReleaseApk(android: { buildType?: string; gradleCommand?: string }): boolean {
  return android.buildType === 'apk' && !debugCommand.test(android.gradleCommand ?? '');
}

export function sideloadedProfiles(eas: unknown): string[] {
  const profiles = easProfilesOf(eas);
  return Object.keys(profiles).filter((name) => buildsReleaseApk(resolveProfile(profiles, name).android));
}

export function easBuildFindings(eas: unknown): string[] {
  const profiles = easProfilesOf(eas);
  const findings: string[] = [];
  for (const name of Object.keys(profiles)) {
    const resolved = resolveProfile(profiles, name);
    const flag = resolved.env[sideloadedFlag];
    if (buildsReleaseApk(resolved.android) && flag !== '1') {
      findings.push(
        `eas.json profile ${name} builds a release APK and does not set ${sideloadedFlag}=1, so the APK a leader sideloads is not compressed`,
      );
    }
    if (!buildsReleaseApk(resolved.android) && flag !== undefined) {
      findings.push(
        `eas.json profile ${name} sets ${sideloadedFlag} and does not build a release APK; only a sideloaded APK is compressed`,
      );
    }
  }
  return findings;
}

const flagInWorkflow = new RegExp(`^\\s*${sideloadedFlag}:\\s*['"]?1['"]?\\s*$`, 'm');

export function deviceWorkflowFindings(workflow: string): string[] {
  return flagInWorkflow.test(workflow)
    ? []
    : [
        `.github/workflows/device.yml does not set ${sideloadedFlag}: '1', so the emulator flows do not run the build a leader sideloads`,
      ];
}
