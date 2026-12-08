export type EasAndroid = { buildType?: string; gradleCommand?: string };

export type EasProfile = {
  extends?: string;
  distribution?: string;
  env?: Record<string, string>;
  android?: EasAndroid;
};

export type EasProfiles = Readonly<Record<string, EasProfile>>;

export type ResolvedProfile = { env: Record<string, string>; android: EasAndroid };

export function easProfilesOf(eas: unknown): EasProfiles {
  const build = typeof eas === 'object' && eas !== null ? (eas as { build?: unknown }).build : undefined;
  return typeof build === 'object' && build !== null ? (build as EasProfiles) : {};
}

export function resolveProfile(profiles: EasProfiles, name: string, seen: string[] = []): ResolvedProfile {
  const profile = profiles[name];
  if (profile === undefined || seen.includes(name)) {
    return { env: {}, android: {} };
  }
  const inherited =
    profile.extends === undefined
      ? { env: {}, android: {} }
      : resolveProfile(profiles, profile.extends, [...seen, name]);
  return {
    env: { ...inherited.env, ...profile.env },
    android: { ...inherited.android, ...profile.android },
  };
}
