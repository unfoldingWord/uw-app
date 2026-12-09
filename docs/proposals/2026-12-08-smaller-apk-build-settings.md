# A smaller sideloaded APK through build settings

Status: approved by the requirements owner in chat on 2026-12-08 ("Let's do it all"), after seeing the
measurements below. Recorded as PRD decision 107. It applies the R8 half of decision 101 and defers that
decision's resource shrinking. No content and no app logic changes.

## Problem

The v0.0.4 release APK (EAS `preview` profile, arm64-v8a and armeabi-v7a) is 147.2 MB. Leaders receive it from
the GitHub release or phone to phone, often where the connection is poor, so its size is the size of the
download. About 71 MB of it is the English content the app carries (ADR 0015), which stays. The rest was
measured on that APK and shown to the requirements owner:

| Part of the APK | Size in the APK | What was found |
|---|---|---|
| `lib/arm64-v8a` | 24.2 MB, stored uncompressed | Deflates to 8.1 MB |
| `lib/armeabi-v7a` | 16.8 MB, stored uncompressed | Deflates to 7.1 MB |
| `classes*.dex`, five files | 19.6 MB compressed, 53.8 MB raw | Java and Kotlin code is not minified; it includes Bouncy Castle post-quantum classes the app never calls |
| `assets/index.android.bundle` | 4.77 MB, stored uncompressed | Deflates to 1.97 MB |
| `org/bouncycastle/pqc/**` Java resources | 1.24 MB | Lookup tables for a signature scheme the app never uses |

Native libraries are stored uncompressed because that is the Android Gradle plugin's default: Android then
loads them straight from the APK, and Google Play compresses the download itself. A sideloaded APK gets no such
help. No `expo-build-properties` plugin was configured, so the Expo template's defaults applied: R8 off, the
bundle stored.

## Change

**One dependency.** `expo-build-properties` `~57.0.24`, the version `npx expo install` chose for Expo SDK 57. It
is Expo's own config plugin for these Gradle properties; it has no native code and runs only at prebuild. It
replaces a hand-written config plugin under `plugins/` that would write the same lines into `gradle.properties`
and `proguard-rules.pro`.

**Settings in `app.config.ts`**, by the plugin's property names for this SDK
(`node_modules/expo-build-properties/build/pluginConfig.d.ts`):

| Property | Value | Builds | Why |
|---|---|---|---|
| `android.enableMinifyInReleaseBuilds` | `true` | Every Android release build | R8 removes Java and Kotlin code nothing reaches |
| `android.extraProguardRules` | `-dontobfuscate` | Every Android release build | See "R8 rules" below |
| `android.enableShrinkResourcesInReleaseBuilds` | `false` | Every build | See Alternatives |
| `android.packagingOptions.exclude` | `/org/bouncycastle/pqc/**` | Every Android build | See "The Bouncy Castle tables" below |
| `android.useLegacyPackaging` | `true` only with `UW_ANDROID_SIDELOADED_APK=1` | Sideloaded APKs | Native libraries are compressed in the APK |
| `android.enableBundleCompression` | `true` only with `UW_ANDROID_SIDELOADED_APK=1` | Sideloaded APKs | The JavaScript bundle is compressed in the APK |

**iOS is not changed.** The plugin also writes four keys into `ios/Podfile.properties.json`
(`EX_DEV_CLIENT_NETWORK_INSPECTOR`, `apple.privacyManifestAggregationEnabled`, `EXPO_USE_PRECOMPILED_MODULES`,
each `true`, and an empty `ios.forceStaticLinking`). Each equals what the Expo template's `Podfile` and Expo's
autolinking already assume when the key is absent, and `expo config --type introspect` shows the Info.plist,
the entitlements and the Android manifest unchanged by the plugin.

**Which builds are sideloaded.** A new environment flag, `UW_ANDROID_SIDELOADED_APK`, read by `app.config.ts`
the way `UW_ANDROID_PACKAGE_INSTALLER` is read today. `eas.json` sets it to `1` in the `preview` and `apk`
profiles, the two that build a release APK a leader installs directly. The `production` profile (an app bundle
for Google Play) and `development` (a debug APK) do not set it, so the Play build keeps uncompressed native
libraries and an uncompressed bundle, as Play prefers. The existing installer flag could not carry this: only
`apk` sets it, and the GitHub release is built from `preview`.

| Profile | R8 | Native libraries | JavaScript bundle | Bouncy Castle tables |
|---|---|---|---|---|
| `development` (debug APK) | off (debug) | uncompressed | uncompressed | left out |
| `preview` (release APK, the GitHub release) | on | compressed | compressed | left out |
| `apk` (release APK that can install a received app) | on | compressed | compressed | left out |
| `production` (app bundle for Google Play) | on | uncompressed | uncompressed | left out |
| Device CI (`assembleRelease`, x86_64) | on | compressed | compressed | left out |

**What the compressed APK costs.** With legacy packaging Android unpacks the native libraries at install time,
which takes storage and makes the install slower, in exchange for an estimated 25.8 MB less to download. The
requirements owner was shown "about 41 MB more on the phone", the sum of both CPU types (24.2 + 16.8 MB). That
is the upper bound: Android unpacks only the libraries for the phone's own CPU type, so the expected cost is
about 24 MB on a 64-bit phone and about 17 MB on a 32-bit one (platform behaviour as documented, not measured
here). A compressed bundle cannot be mapped into memory, so the app reads and inflates 4.77 MB at every cold
start; React Native 0.79 stopped compressing it for that reason. The cost on a low-end phone has not been
measured. Each is one property, and turning it off is a one-line change.

**R8 rules.** The Expo template applies the Android Gradle plugin's `proguard-android.txt`, the variant without
optimisation passes, and its own `proguard-rules.pro`; R8 shrinks and, by default, renames. What follows was
read in the source under `node_modules` and `modules/`; no R8 build has run on it yet:

- React Native ships consumer rules (`ReactAndroid/proguard-rules.pro`) that keep every class implementing
  `NativeModule` with all its members, every `native` method and everything annotated `@DoNotStrip`.
  `react-native-tcp-socket` ships no rules and needs none: `TcpSocketModule` is a `NativeModule`, the generated
  package list names `TcpSocketPackage` in code, and the package holds no JNI and no reflection.
- `expo-modules-core` ships consumer rules that keep the constructor and `definition()` of every class
  extending `Module`, every `Record`, and everything annotated with its own `@DoNotStrip`. The three local
  modules (`uw-archive`, `uw-radio`, `backup-exclusion`) are plain `Module` classes with no records, no JNI and
  no reflection, so those rules cover them. `expo-sqlite` annotates its JNI bindings with `@DoNotStrip`.
- `react-native-svg`, `react-native-reanimated` and `react-native-worklets` ship their own consumer rules.
  `react-native-screens`, `react-native-gesture-handler` and `react-native-safe-area-context` ship none; their
  JNI entry points carry React Native's `@DoNotStrip` or are `native` methods, and their view managers are
  `NativeModule` classes, so the React Native rules above cover them. The other linked Expo packages hold no
  JNI of their own.
- No keep rule is added, because none could be named. One rule is added, `-dontobfuscate`: the app has no crash
  reporter, so a stack trace reaches us only from the device CI's log or from a phone a person reads with
  `adb`, and nothing in the release path stores a build's `mapping.txt` to make renamed frames readable. It
  also removes lookups by class name as a way for R8 to break a path the emulator flows do not reach
  (transfer needs two phones). The cost is longer names in the dex, estimated at well under 1 MB and not
  measured.

**The Bouncy Castle tables.** `react-native-tcp-socket` depends on `org.bouncycastle:bcprov-jdk15to18:1.78.1`
and `bcpkix-jdk15to18:1.78.1` (`node_modules/react-native-tcp-socket/android/build.gradle`). Its Java source
imports two Bouncy Castle classes, `PemReader` and `PemObject`, in `SSLCertificateHelper`, to read a PEM key
when a caller asks for TLS. It registers no security provider, and the app's Transport adapter opens plain TCP
only (`createServer({ noDelay })` and `createConnection({ host, port, connectTimeout })` in
`src/platform/transport.ts`). In the 1.78.1 jar from Maven Central the only entries under
`org/bouncycastle/pqc/` that are not classes are `crypto/picnic/lowmcL1.bin.properties`, `lowmcL3.bin.properties`
and `lowmcL5.bin.properties` (1,221,059 bytes raw); the only classes that name them are
`LowmcConstantsL1`, `L3` and `L5` in the same package; and the classes reachable from `PemReader` and `PemObject`
number 16, none under `pqc`. The tables are therefore loaded on no path the app uses, and
`/org/bouncycastle/pqc/**` is left out of every Android build. R8 is expected to remove the classes; that is
estimated, not observed.

**Device CI.** The Android job already builds `:app:assembleRelease` and drives that APK with Maestro, so it
runs the minified build from now on. Its job environment sets `UW_ANDROID_SIDELOADED_APK=1`, so the emulator
flows also run with compressed native libraries and a compressed bundle, the settings a sideloaded APK gets;
`-PreactNativeArchitectures=x86_64` stays. `device/ci/apk-report.sh` now prints, for the built APK, the stored
and raw size of each part (each `lib/<abi>`, `classes*.dex`, the bundle, the other assets, `res`,
`resources.arsc`, Java resources, `META-INF`), whether the native libraries and the bundle are compressed, and
how many Bouncy Castle post-quantum entries remain, in the job log and the job summary.

**A check.** `npm run checks` gains `build-settings`: it reads the Gradle properties prebuild would write, for
a store build and for a sideloaded build, the profiles in `eas.json` and the device workflow, and fails when R8
is off or would rename classes, resource shrinking is on, the Bouncy Castle tables are packaged, a sideloaded
build is not compressed, a store build is, a release APK profile lacks the flag, any other profile sets it, or
the device CI does not set it.

**Estimated saving for the sideloaded APK**, none of it observed in a build yet: 25.8 MB from the native
libraries, 2.8 MB from the bundle, about 1.2 MB from the tables, and 8 to 12 MB from R8 (less whatever keeping
class names costs), so about 38 to 42 MB of 147.2 MB. The device CI's report and the next release build give
the measured numbers.

## Alternatives

- **Resource shrinking (`enableShrinkResourcesInReleaseBuilds`), as decision 101 named.** Not turned on. The
  app finds the carried archives and the fonts in `res/raw` by name at run time, from names that exist only in
  the JavaScript bundle, which the shrinker does not read. Expo's `export:embed` writes a `res/raw/keep.xml`
  that lists every Metro asset, which should protect them, but that is read from the tool's source, not
  observed in a build. The one emulator flow that checks the carried English, `english-ready-offline.yaml`, is
  still tagged `optional`, so an emptied archive would not fail the job. The gain is small beside the risk to
  ON-5. It can be proposed again once that flow is required, a build's report shows `res` unchanged for the
  carried archives, and a phone installs English with no connection.
- **Compress native libraries and the bundle in every build with one global value.** Simpler, but the Play
  build would then make every phone unpack the libraries and inflate the bundle for no smaller download.
- **Set the Gradle properties from `eas.json` with `ORG_GRADLE_PROJECT_...`, as the CPU types are.** The
  property names hold dots (`expo.useLegacyPackaging`, `android.enableBundleCompression`), which an environment
  variable name cannot carry reliably, and R8 and the packaging exclusion still need a place in the config.
- **A local config plugin under `plugins/`.** The proposal of 2026-11-05 named it as the alternative to this
  dependency. It would re-implement what Expo maintains for each SDK's Android template.
- **Rename classes too (R8's default) and archive `mapping.txt` for every release.** A little smaller, but it
  needs a place to keep each build's mapping and a step that nobody runs today.
- **Replace `react-native-tcp-socket` to drop Bouncy Castle entirely.** A change to the Transport adapter, not
  a build setting. R8 is expected to remove nearly all of it.
- **App bundle splits or one APK per CPU type for the GitHub release.** Halves the native libraries again, but
  a leader would have to pick the right file, and a phone-to-phone transfer sends whatever the sender has.

## Rules affected

- Rule 4: `app.config.ts` and `eas.json` are shared roots; this proposal is their review. `package.json`
  gains one dependency (section 6), recorded in `docs/dependencies.md`.
- Section 3: no native module is added. `expo-build-properties` is a config plugin with no native code.
- `docs/architecture.md` ("Every rule is a check") gains the `build-settings` row.
- Decision 101 said R8 and resource shrinking turn on "once the device CI's release build proves them". R8 is
  turned on in the same change that lets the device CI prove it, so the proof is the device CI run of this
  change and the next release build, both recorded in `docs/progress_tracker.md`; resource shrinking waits.
- No rule is broken, so there is no entry in `docs/exceptions.md`.
