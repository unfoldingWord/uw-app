# Progress tracker

What actually ran, append-only, newest first. Each entry says what was run, what was observed, and what was
not verified.

## 2026-12-08 First device run of the smaller carried content (decisions 108 and 109), Android emulator in CI

Device CI on 458473f (job 147179672547, Android emulator, x86_64 release build, 85.6 MB; iOS simulator below).

- **Observed working:** the Kotlin Brotli decoder and the WebP Image Pack on a device for the first time. The
  Licence page listed every English resource as "Came with the app" and none "From the catalog"; Settings showed
  "Story pictures · 16 MB, shared" and "English · 241 MB".
- **Flow fault:** `english-ready-offline.yaml` failed both passes at a step added with this change and never run
  before: after Back from the Licence page it waited for "Theme", which is off screen because Settings is still
  scrolled to the Licence row. It now waits for "Licence and attribution". The steps after it (Study, the story
  list, the picture on frame 1) have still never run.
- **First launch is slower:** "ready offline in English" took 33 and 34 s, against 16 and 18 s on `main` (cbd5a4e)
  and 12 and 13 s on the build-settings branch (R8). The text was written three times. `Files.adopt` now moves a
  file already in the cache directory instead of copying it. The time after that change is not yet observed.
- **One pass of `download-language.yaml` failed** ("Read in Kiswahili" not found) after passing in the first pass:
  its screenshot shows "0 languages" in the catalog and the story pictures still being placed, 80 s after launch.
  No app log is kept in CI, so the cause is not observed; a busier first launch delaying the catalog is an
  inference.
- **iOS (job 147179672734):** the Swift decoder compiled and ran: Settings showed "Story pictures · 16 MB, shared"
  and "English · 241 MB", and "ready offline in English" took 28 and 59 s. The same flow failed both passes at
  `scrollUntilVisible: 'Licence and attribution'` with the row on screen: a Settings row's accessible name is its
  title and its detail joined, which is the only text iOS gives Maestro, so the flow now matches
  `'Licence and attribution.*'`. The Licence page and the story picture steps have not run on iOS.
- **Not verified:** the platform `adopt` change cannot run in Node; the next device CI run is its first.

## 2026-12-08 The carried story pictures are WebP, found by name without the extension (ON-5, LA-3, decision 109), sim, live lock and fetch

Node v22.23.5, 4 cores, sharp 0.35.6 with libwebp 1.6.0 on Linux x64. Nothing ran on a phone, an emulator or EAS.
No picture was looked at on a phone.

- **Red:** with the fixture bundle's Image Pack re-encoded (one-pixel WebP stand-ins, `sim/pictures.ts`) and the
  kernel unchanged, `ON-5.the-carried-pictures-are-webp-and-every-frame-finds-its-picture` failed at "frame 2 finds
  the carried WebP by its name without the extension" (`undefined` where the `.webp` path was expected), and the
  existing `ON-5.english-ready-offline-on-first-launch` failed at `englishStory?.frames.some((frame) => frame.image
  !== undefined)`: `sim: 91 scenarios, 89 passed, 2 failed`. `src/lib/corpus/layout.test.ts` failed with
  `pictureStem is not a function` and `imageStemKeys is not a function`. In `scripts/bundled`, 5 tests failed and
  `pictures.test.ts` did not load: a version 4 lock still parsed, the image archive pinned no recipe, the carried
  pack held no `image/webp`, a build with another recipe was not refused.
- **Green:** `imageFor` looks in a burrito for the cited name, then for a picture whose name matches without its
  extension, the language's own burrito before the Image Pack. The scenario shows frame 1 from the language's own
  JPEG, frame 2 from the carried `obs-en-01-02.webp`, every cited frame with a media address, the carried burrito
  valid as `images` with `flavor.reencoded` naming JPEG, the recipe and the source, a pack built from the catalog
  on another phone still JPEG and shown, and, after the carried pack is removed and the catalog pack installed,
  the JPEG pack in its place with the language picture still first. The lock is version 5 and pins `reencoded`
  for the Image Pack; a changed source picture is drift and refused; a carried pack that claims another recipe,
  another source digest or another source type is made again; `fetchBundled` refuses a lock whose recipe is not
  the build's. `pictures.test.ts` encodes a real 640 by 360 JPEG with sharp to a smaller WebP of the same size,
  the same bytes twice, and decodes the fixture's one-pixel WebP to the colour it was built with.
- **A fetch that failed, and its cause:** the first cold `npm run bundled:fetch` of this change ended
  `bundled:fetch: FAIL, fetch failed` after `en_tn.br` was written. The previous entry's fetch downloaded and
  compressed four archives at once; Brotli runs on libuv's four threads, which DNS lookups also need, so a
  download that started while four compressions ran could not connect. The 111.5 s run in the previous entry
  passed with that hazard in it. `fetchBundled` now downloads, verifies and re-encodes everything first, one
  archive at a time as it did before 2026-12-08, and only then compresses them together; a failed download now
  names its address. Not reproduced a second time on purpose; the cause is an inference from the code and the
  one failure.
- **Live:** `npm run bundled:lock` (44.5 s, re-encoding once to measure): the diff to the version 4 lock is the
  version, the Image Pack's `bytes` (49,299,875 to 15,724,356) and its `reencoded` recipe; 261.3 MB on the phone.
  `npm run bundled:fetch`, nothing cached: 14 made in 111.9 s (30.7 s before both changes), 32,138,736 bytes
  carried where 73,578,108 were: the 13 text archives 17,121,001 (the same bytes per file as the previous entry's
  run), `obs_images.br` 15,017,735 where `obs_images.zip` was 37,838,612. With the text present and only the
  pictures to make (before the reordering above): 61.0 s. The 598 WebP pictures are 15,521,972 bytes, 31.6 percent of the JPEG bytes
  (49,099,580), all 640 by 360 like their sources; PSNR against the decoded JPEG is 32.3 dB on average and
  28.0 dB at the lowest (`obs-en-16-18`), which looked a little softer in the fine line work beside its JPEG on
  a desktop and otherwise the same.
- **Verify:** `npm run verify` online, from a copy outside `/home/user/uw-app`, exit 0: 1005 tests in 106 files,
  knip, the checks, `sim: 91 scenarios, 91 passed, 0 failed`, trace 52 Must 0 unproven, contract 22 fixtures and
  every live release ok but the known `en_obs-tf` gap, `bundle` Android and iOS pass with 14 stand-in archives.
  `npm run bundle` with the 14 fetched files: Android and iOS pass, 14 carried archives each.
- **Not verified:** WebP pictures drawn by React Native's `Image` on Android or iOS; how quality 50 looks on a
  phone screen; the APK size (73.6 MB less 32.1 MB suggests about 41 MB smaller than 147.2 MB; no build made
  it); sharp installing and encoding on macOS or on EAS; that libwebp on another machine gives the same bytes
  (the lock does not need it to). `device/flows/english-ready-offline.yaml` gained story steps (open story 1,
  assert neither picture notice shows, screenshot) that Maestro has not run, in a flow tagged `optional`. No
  scenario calls `update` on the Image Pack: the fixtures hold one `en_obs` release.

## 2026-12-08 The carried text is one Brotli stream over a stored zip (ON-5, decision 108), sim, live lock and fetch, desktop JVM

Node v22.23.5, 4 cores. Nothing ran on a phone, an emulator or EAS. The Swift was not compiled anywhere. The
Kotlin was compiled and run on a desktop JVM, not on Android.

- **Red:** `scripts/bundled/carry.test.ts` failed to load before `carry.ts` existed (`Cannot find module './carry'`).
  With `carry.ts` present and the old `fetch.ts`, `lock.ts` and `bundle/carried.ts`, 8 of 38 tests in
  `scripts/bundled` failed: fetch wrote `.zip` files where the test reads `.br` (`expected [ 'obs_images.zip', ...]
  to deeply equal [...]`), the platform module imported `.zip`, a version 3 lock still parsed, stand-ins were named
  `.zip`, and the export count read `zip` (`expected 1 to be 2`). `src/platform/carried.test.ts` failed to load
  before `carried.ts` existed.
- **Green:** `scripts/bundled/carry.ts` writes a burrito as a stored zip (sorted entries, one timestamp, the recipe
  in the zip comment), compresses it with Brotli quality 10 window 24 and opens it again under a byte limit.
  `fetchBundled` verifies the source, carries it, reads the carried file back and verifies that too; the same
  bytes come out on a second directory; a carried file cut in half, damaged in the middle, compressed from a zip
  of another recipe or not Brotli at all is made again and the rest are kept. The lock is version 4 and records the
  size of the zip the phone adopts. `src/platform/carried.ts` (7 tests, fake device) decodes one archive at a time,
  asks for the asset again when its cached copy is gone, removes what it wrote on failure and maps a file that
  does not decompress to `files.io` and a full phone to `files.no-space`.
  `ON-5.a-carried-text-that-does-not-decompress-is-placed-on-the-next-start` passed on its first run and was never
  red: the kernel already retried a coded open failure, and the scenario pins the code the adapter now gives.
- **Measured, quality:** all 14 archives compressing at once, quality 11: 16.43 MB for the 13 text archives in
  290.6 s (`en_ust` 288 s, `en_ult` 252 s). Quality 10: 17.15 MB in 88.2 s (`en_ust` 79 s). `BROTLI_MODE_TEXT`
  gave the same bytes as the default mode at quality 10. Quality 10 chosen; the bound was three extra minutes.
- **Live:** `npm run bundled:lock` pinned the same content as the version 3 lock (the diff is the version, the date
  and each `bytes`): 294.8 MB on the phone. `npm run bundled:fetch` before this change: 73.6 MB in 30.7 s. After,
  with nothing cached: 49.74 MB carried in 111.5 s (text 17.12 MB: `en_ult` 8.88 to 3.50, `en_ust` 10.41 to 4.43,
  `en_tn` 8.77 to 5.12, `en_tw` 2.44 to 1.28, `en_twl` 2.44 to 1.28; the JPEG Image Pack 37.84 to 32.62, which the
  next entry replaces). Run again with the files present: 14 kept, none made, 13.0 s.
- **Android decoder on a desktop JVM:** `BrotliFile.kt` and `UwArchiveModule.kt` compiled with the Kotlin 2.0.21
  compiler against `org.brotli:dec:0.1.2` and hand-written stand-ins for `android.net.Uri` and the Expo module
  DSL. `decompressBrotli` decoded all 14 experimental quality 10 files to the sha256 Node's decoder gives
  (`en_ust`, 99 MB, in about 0.3 s) with `-Xmx32m`, and refused a file cut in half (`Invalid backward
  reference`), one byte short (`Corrupted padding bits`), damaged, empty, not Brotli, and over its limit. Through
  the stand-in DSL, `decompress` then `extract` unpacked 1021 files from `en_tw`, and a refused file left nothing
  behind. The stand-ins prove the Kotlin and the decoder, not the real Expo binding.
- **Verify:** `npm run verify` online, from a copy outside `/home/user/uw-app`, exit 0: 993 tests in 104 files,
  knip, the checks, `sim: 90 scenarios, 90 passed, 0 failed`, trace 52 Must 0 unproven, contract 22 fixtures and
  every live release ok but the known `en_obs-tf` gap, `bundle` Android and iOS pass with 14 stand-in `.br`
  archives. `npm run bundle` with the 14 fetched files in `content/bundled`: Android and iOS pass, 14 carried
  archives each.
- **Not verified:** the Swift `decompress` (the Compression framework's Brotli decoder with window 24) on any
  Apple device or compiler; the Kotlin inside a real Expo module on Android, and its memory on a low-end phone;
  the Gradle resolution of `org.brotli:dec:0.1.2` in the app build; that Metro's `.br` assets reach `res/raw` and
  the iOS bundle and that `expo-asset` opens them; the APK size; first-launch time now that the phone writes the
  text three times. `device/flows/english-ready-offline.yaml` gained Licence page steps that were never run by
  Maestro. That flow is tagged `optional`, so a decoder that fails on a device will not fail the device job; read
  its result.
## 2026-12-08 The Arabic flow names Settings rows the way iOS reads them, not yet run

Nothing ran. On every iOS run since the flow was added, `device/flows/rtl.yaml` failed both passes at
`"App language" is visible`, while it passes on Android. Observed on PR #119's iOS run (job 147179672734): a flow
looking for `'Licence and attribution'` failed with that row on screen. `src/shared/ui/ListRow.tsx` gives a row
the accessible name "title, detail", which is the only text iOS gives Maestro; Android also exposes the title
alone. The flow now matches `'App language.*'` and `'العربية.*'`. That this is the whole cause of the Arabic
failure is an inference until the iOS job runs; the steps after the language choice have never run on iOS.

Observed afterwards on this change's own iOS run (job 147209334504): the flow found "App language" and chose
Arabic for the first time. It then failed both passes after the reload: once `"تبديل المظهر" is visible` was false
after 90 s, once Maestro reported "App crashed or stopped while executing flow". What the app does on iOS after the
right-to-left reload is not yet investigated. Android passed the whole flow.
## 2026-12-08 Build settings for a smaller sideloaded APK (decision 107), config, prebuild and checks only

Node v22.23.5. **No Gradle build and no EAS build ran here, and nothing ran on a phone or an emulator.** The size
saving and R8's safety are unobserved until the device CI runs this change and a release is built. A local Gradle
build was tried and stopped: installing the Android SDK needs its licences accepted, which is a person's step.
Proposal `docs/proposals/2026-12-08-smaller-apk-build-settings.md`.

- **Prebuild, observed.** `npx expo prebuild --platform android --no-install --clean` in a copy outside the
  repository, twice. With `UW_ANDROID_SIDELOADED_APK=1`, `android/gradle.properties` holds
  `android.enableMinifyInReleaseBuilds=true`, `android.enableShrinkResourcesInReleaseBuilds=false`,
  `android.packagingOptions.excludes=/org/bouncycastle/pqc/**`, `expo.useLegacyPackaging=true` and
  `android.enableBundleCompression=true`. Without the flag the last two are `false` and `diff` shows no other
  line changed. `android/app/proguard-rules.pro` ends with the generated `-dontobfuscate`. With and without the
  plugin, `expo config --type introspect` gives the same Info.plist, entitlements and Android manifest; the
  plugin adds four `Podfile.properties.json` keys that equal the template's defaults.
- **Check, red then green.** `build-settings` failed with 10 findings on a copy with resource shrinking on, the
  exclusion and `-dontobfuscate` removed, legacy packaging on for every build, bundle compression off, the flag
  taken out of the `preview` profile and out of `device.yml`; and with "is not true, so R8 does not remove" for
  both builds when minify was off. It passes on the tree: "R8 on with -dontobfuscate, resource shrinking off,
  /org/bouncycastle/pqc/** left out. With UW_ANDROID_SIDELOADED_APK=1 (eas.json preview, apk, and the device CI)
  native libraries and the JavaScript bundle are compressed; without it they are not".
- **Bouncy Castle, read not run.** `bcprov-jdk15to18-1.78.1.jar` (Maven Central mirror, sha1 `83bfa8229f7127d933161aefb281e54a9ffcf9f4`): the
  only entries under `org/bouncycastle/pqc/` that are not classes are the three Picnic `lowmcL*.bin.properties`
  tables, 1,221,059 bytes; only `LowmcConstantsL1`, `L3` and `L5` name them; 16 classes are reachable from
  `PemReader` and `PemObject`, the two classes `react-native-tcp-socket` imports, none under `pqc`.
- **Report script, on a stand-in.** `device/ci/apk-report.sh` ran with mawk against two hand-made zip files and a
  stub `aapt2`: it printed each part's files, stored MB and unpacked MB, "Native libraries: compressed" and
  "stored uncompressed", the bundle likewise, and 0 and 3 post-quantum entries. It has not read a real APK or a
  real `aapt2 dump xmltree`.
- **Verify:** `npm run verify` online, from a copy outside `/home/user/uw-app`: 988 tests in 103 files, knip,
  `10 checks, 0 pending, none failed`, `sim: 89 scenarios, 89 passed, 0 failed`, trace 52 Must 0 unproven,
  contract 22 fixtures and every live release ok but the known `en_obs-tf` gap, `bundle` Android and iOS pass
  with 14 stand-in archives.
- **Not verified:** that R8 completes on this app (missing-class errors, the 2 GB Gradle heap); the size of any
  APK; that the exclusion pattern removes the tables and that R8 removes the Bouncy Castle classes; that the app
  starts and runs minified, above all on the paths the emulator flows do not reach (transfer over TCP and mDNS,
  audio, share, import from a file); install time and storage with compressed native libraries; cold start with
  a compressed bundle; that EAS passes the new flag to prebuild as it does `UW_ANDROID_PACKAGE_INSTALLER`.

## 2026-12-07 A removal made while a request waits on placement stays removed (ON-5), sim only

Node v22.23.5. Nothing ran on a phone, an emulator or EAS. Review found a regression from the entry below: a
request that waited on placement ran the catalog path even when the leader had removed the language in the
meantime, so the language came back and was downloaded again. Reproduced here before the fix.

- **Red:** `ON-5.a-removal-while-a-request-waits-on-placement-stays-removed` failed at "the removed language does
  not come back": `placeBundled()` and `installFromCatalog('language:qaa')` started together, `remove` called from
  `onChange` once the language was placed; `remove` returned ok, then a catalog `PackInstalled` of 11 resources
  (`source` `catalog`) put `language:qaa` back.
- **Green:** `packs.ts` counts removals per pack; a request that waited on placement returns the placement's outcome
  when the pack was removed while it waited and is no longer installed (or `pack.not-found`, with its `Failure`
  event, when there is no placement outcome), and runs the catalog path otherwise. The same scenario then shows a
  later request after a restart still installs the removed language from the catalog. The reviewer's scratch
  variants (formation during placement online and offline, request then remove) give the same results as before
  the change; `ON-5.formation-asked-for-during-placement-is-installed` and `ON-5.another-language-after-the-carried-one`
  still pass.
- **Verify:** `npm run verify` online, from a copy outside `/home/user/uw-app`: 976 tests in 102 files,
  `sim: 89 scenarios, 89 passed, 0 failed`, trace 52 Must 0 unproven, contract 22 fixtures and the live catalog,
  `bundle` Android and iOS pass with 14 stand-in archives.
- **Not verified:** a phone or EAS build. Not addressed: a formation request made offline before the catalog was
  ever refreshed still returns `ok` without formation. A scratch scenario (not kept) showed the plain catalog path
  gives the same `ok` after placement has finished, so it is the catalog path's answer when no catalog is stored,
  not something the wait introduces.

## 2026-12-07 Placement leaves an installed release alone, and a request made during placement is reconciled (ON-5, LA-7), sim only

Node v22.23.5. Nothing ran on a phone, an emulator or EAS. Two review findings on the bundled-English pull request,
both reproduced here before the fix.

- **Red:** `ON-5.formation-asked-for-during-placement-is-installed` failed at "the formation the reader asked for
  is on the phone": `installFromCatalog('language:qaa', { withRows: ['formation'] })` made while `placeBundled()`
  ran returned the placement's `ok` and no formation burrito existed. `LA-7.an-older-installed-release-stays-when-the-app-carries-a-newer-one`
  failed at "nothing is placed over the language already on the phone": with `qaa_tn` v1 from the catalog and v2
  carried, `placeBundled()` alone installed v2 (`PackInstallStarted` source `bundled`, releases `qaa_tn` v2).
  `src/lib/packs/carried.test.ts` (any tag counts as present; another publisher is a different resource) failed 2 of
  5 against the old `carriedMissing`.
- **Green:** a catalog request that waits for placement now runs through `installFromCatalog` with its own options
  afterwards, so missing catalog releases and requested optional rows are installed; offline the formation request
  ends `ok: false` with `PackFailed` `http.offline` on `qaa_obs-tf` while the carried pack is in place.
  `carriedMissing` counts a burrito of the same publisher and resource at any tag as present, so placement fills
  only resources that never arrived and marks the pack; tags move only through `update`. `compareTags` lost its
  only caller and was deleted (grepped the repo: only its own test referenced it). `ON-5.another-language-after-the-carried-one`
  still passes.
- **Decision:** `updates()` still offers only what the stored catalog lists. Offering a newer carried release when
  the catalog is unreachable would need `update` to install from the Bundled source, a new path with no screen
  asking for it, so it was left out.
- **Verify:** `npm run verify` online, from a copy outside `/home/user/uw-app`: 975 tests in 102 files, knip,
  9 checks, `sim: 88 scenarios, 88 passed, 0 failed`, trace 52 Must 0 unproven, contract 22 fixtures and every
  live release ok but the known `en_obs-tf` gap, `bundle` Android and iOS pass with 14 stand-in archives.
- **Not verified:** a phone or EAS build; an existing installation actually upgrading to a build with carried
  content (the scenario stands in for it by installing from the catalog before the first placement).

## 2026-12-06 The bundled lock also pins metadata.json, so provenance cannot change unnoticed (ON-5), sim, live lock and fetch only

Node v22.23.5. Nothing ran on a phone, an emulator or EAS, and the `bundled` workflow was not run. Review found
that lock version 2 accepted an `en_obs.zip` whose `metadata.json` named another title, an "All rights reserved"
licence and French, and an `en_obs_twl.zip` with those edits and a reset ingredient scope; both reproduced here
against the real fetched archives (`fetchBundled` on `en_obs`, `en_obs_twl` and `en_tw`: ACCEPTED, 3 written).

- **Red:** `scripts/bundled/content.test.ts` (8 new cases: another title, licence statement, language or
  ingredient scope is drift for the lock and refused by fetch) and `bundled.test.ts` (a lock with no or malformed
  metadata digests, or version 2, is refused) failed against lock version 2.
- **Green:** lock version 3 adds one sha256 per top-level `metadata.json` section, keys sorted, leaving out only
  `meta.generator` and `meta.dateCreated`; the converter-only case now also rewrites `dateCreated` and reorders the
  sections and is still accepted with the lock text and date unchanged. The two reviewer edits are now refused:
  "metadata.json differs in copyright, identification, languages".
- **Lock, live:** `npm run bundled:lock` against git.door43.org: 14 archives, about 73.6 MB, every release, commit,
  upstream and ingredients digest the same as version 2; only the metadata digests were added. A second run:
  `content unchanged since then`. `src/platform/bundled-archives.ts` did not change.
- **Fetch, live:** `npm run bundled:fetch` from an empty `content/bundled/`: 14 fetched (73.6 MB), verified and
  placed offline in the sim.
- **Verify:** `npm run verify` online, from a copy outside `/home/user/uw-app` (inside it Vitest resolves the
  parent checkout's tsconfig, which has no `node_modules`), with the real archives: 974 tests in 102 files, knip,
  9 checks, `sim: 86 scenarios, 86 passed, 0 failed`, trace 52 Must 0 unproven, contract 22 fixtures and every
  live release ok but the known `en_obs-tf` gap, `bundle` Android and iOS pass with 14 carried archives.
- **Not verified:** a phone or EAS build; the `bundled` workflow summary as rendered on GitHub.

## 2026-12-06 The bundled lock pins content, not zip bytes (go-rc2sb v0.9.1, ON-5), sim, live lock and fetch only

Node v22.23.5. Nothing ran on a phone, an emulator or EAS, and the `bundled` workflow was not run. Door43
regenerated every `/sb/` archive under `go-rc2sb` v0.9.1, so every sha256 in lock version 1 failed.

- **Red:** `scripts/bundled/content.test.ts` (13 cases) failed against the sha256 lock: `driftOf` did not exist,
  and fetch refused a changed, added or removed ingredient and a moved primary revision only as "is N bytes, and
  the lock pins M", not by what changed. `bundled.test.ts` "fails loudly" (last zip byte flipped) now passes the
  pins with the same content, so it was removed; the content cases replace it.
- **Green:** lock version 2 pins each archive's primary repository and revision, upstream revisions, ingredient
  count and a sha256 over the sorted path, md5 and size of every ingredient; size is approximate and gates
  nothing. A converter-only rewrite is accepted by fetch and leaves the lock text and date unchanged; content and
  revision changes are drift and refused; an ingredient whose bytes no longer match its md5 is refused by the
  content contract.
- **Lock, live:** `npm run bundled:lock` against git.door43.org pinned 14 archives, about 73.6 MB (was 70.9).
  `en_ta`, `en_tn`, `en_tq`, `en_tw`, `en_twl`, `en_ult` and `en_ust` moved from v91 to v92 (new releases);
  `en_obs-twl` v3 kept its commit but its content changed (965 ingredients, the Words payload embedded, upstream
  `unfoldingWord/en_tw` 2c41a0a); `en_obs` v9, `en_obs-sn` v5, `en_obs-sq` v4, `en_obs-tn` v13, `en_obs-tq` v10
  and the Image Pack kept tag and commit with sizes within 2 bytes. Whether their ingredients equal the v0.9.0
  archives is not proven: those bytes are gone and lock version 1 held only sha256. A second `bundled:lock` wrote
  both files byte for byte again, `content unchanged since then`, so the Image Pack build is deterministic.
- **Fetch, live:** `npm run bundled:fetch`: 14 archives (73.6 MB) verified by pins and the content contract and
  placed offline in the sim.
- **Verify:** `npm run verify` online, from a copy outside `/home/user/uw-app`, with the real archives in
  `content/bundled/`: 966 tests in 102 files, knip, checks, `sim: 86 scenarios, 86 passed, 0 failed`, trace 52 Must
  with 0 unproven, contract 22 fixture burritos 0 failed and live 322 entries (`en_obs-twl` v3 ok), both bundles
  with 14 carried archives.
- **Not verified:** `verify` without the archives (stand-ins), the `bundled.yml` summary on GitHub, any device or
  EAS build.

## 2026-12-06 Story helps told by OBS.tsv, not by scope (go-rc2sb v0.9.1, en_obs-twl v3), sim and live contract only

Node v22.23.5. Nothing ran on a phone. `go-rc2sb` v0.9.1 now scopes `en_obs-twl` v3's `OBS.tsv` to Bible books,
links `./payload/kt/god.md` and embeds the Words dictionary with `unfoldingWord/en_tw` named upstream; the
validator took it for book Word Links and refused it (`pack.invalid-burrito`, CI verify run 46829176007).

- **Red first:** `LA-2.story-word-links-either-shape` failed on the new fixture `qaa_obs-twl` v2 with
  `pack.invalid-burrito`, then (validator fixed) on the embedded article stored twice beside `qaa_tw`, then
  passed. Three new `validate.test.ts` cases failed against the old `flavors.ts`; the case that still refuses a
  multi-book `tn_GEN.tsv` passed both before and after. The `corpus-dcs.test.ts` case for the new shape with no
  Words installed failed on the missing title, then passed.
- **Verify:** `npm run verify` green online with a private `TMPDIR`, from a copy of the worktree outside
  `/home/user/uw-app` (inside it, vitest resolves `src/lib/**/*.test.ts` against the parent checkout's
  `tsconfig.json`, which has no `node_modules`): 929 tests in 99 files, 9 checks, 78 of 78 scenarios, trace 51
  Must with 0 unproven, contract 22 fixture burritos 0 failed, live 322 entries with `en_obs-twl` v3 `ok`
  storyHelps, both bundles.
- **Ingest:** `CI=true npm run contract` installed all 13 English defaults, `en_obs-twl@v3` 1.1 MB on the phone:
  394 of its 963 embedded payload files match `en_tw` v92 by path, size and md5 and are kept once; the other
  569 differ (it embeds `en_tw` at `2c41a0a`) and stay in the burrito.
- **CI:** `shots.yml` pinned to `ubuntu-24.04` (run 46829175967 failed installing Chromium on `ubuntu-26.04`).
- **Not verified:** the story reader on a device or in web shots; the `device.yml` Android job on `ubuntu-26.04`
  (its last run there failed on an earlier, branch-only step).

## 2026-12-02 A removal while placement is running stays removed (ON-5, second review of PR #115), sim only

Node v22. Nothing ran on a phone or an emulator.

- **Red:** `ON-5.a-removal-during-placement-stays-removed` starts `placeBundled()` and `remove(language:qaa)`
  together, so the removal enters the serial queue before placement does. On d9f3555 it failed with "placement does
  not put the removed language back" in each of its three cases, each run alone: a pack partial and waiting for a
  retry, a whole pack whose mark was never written, and a pack downloaded from the catalog before the app carried it.
  In each, placement installed every carried archive again and marked the pack.
- **Green:** placement now skips a pack inside the serial queue once it is marked or removed. The scenario passes.
  `npm run verify` ran check, typecheck, `Tests 947 passed (947)`, unused, checks, `sim: 85 scenarios, 85 passed, 0
  failed` and trace (52 Must, 0 unproven), then stopped at `contract` on the same live `unfoldingWord/en_obs-twl v3`
  failure recorded below on the base commit. `npm run bundle` run on its own passed for Android and iOS.
- **Not verified:** the launch-time race on a device, where `app/_layout.tsx` starts placement without awaiting it.

## 2026-12-02 Partial carried placement and removal after a lost mark (ON-5, review of PR #115), sim only

Node v22. Nothing ran on a phone or an emulator.

- **Red:** `ON-5.a-carried-resource-that-fails-is-placed-on-the-next-start` failed at its first status check
  (`true !== false`: the notes archive replaced with invalid bytes, placed offline, and `status('qaa')` reported
  complete). `ON-5.a-removal-stays-when-the-placed-mark-was-not-written` failed with "the removed language is not
  put back" (the bundled mark refused by `db.failWrites`, the language removed, restarted, and placed again).
  `src/lib/packs/carried.test.ts` failed to load before `carried.ts` existed.
- **Green:** placement now installs only the carried archives a pack lacks (a release at the carried tag or newer
  counts as present) and marks the pack only once none is missing; removing a carried pack writes the mark in the
  same transaction as the deletion; status lists a carried resource that did not arrive as missing. Both scenarios,
  the transient stories and helps case, the other ON-5 and LA-7 scenarios, and the unit tests pass. `npm run verify`
  ran check, typecheck, 946 tests, unused, checks, `sim: 84 scenarios, 84 passed, 0 failed` and trace (52 Must, 0
  unproven), then stopped at `contract` on a live release: `unfoldingWord/en_obs-twl v3` has a TSV ingredient whose
  scope names more than one book. The same failure was observed on the base commit 28e8867, so it is not this change.
  `npm run bundle` run on its own passed for Android and iOS.
- **Not verified:** no carried archive was opened on a device; there is no per-resource removal in the app (grepped),
  so none is covered.

## 2026-12-02 The bundled lock keeps its date while the pins are unchanged, tests only

Node v22. `npm run bundled:lock` was not run against the live Door43 catalog and the `bundled` workflow was not
run, so the live resolution and the step summary are unobserved; the committed lock and its archives are untouched.

- **Red:** a new case in `scripts/bundled/bundled.test.ts` resolves the fixture catalog for `qaa` on 2026-11-06,
  then again on 2026-12-02 with the first lock as committed. Observed red: the later lock carried a new
  `resolved`, so the lock text differed (2 failed, 7 passed).
- **Green:** `resolveLock` takes an injected clock and the committed lock, and keeps the committed date when the
  language and every archive are unchanged; a changed pin still takes the day's date. `bundled-archives.ts`
  carries no date. `npm run verify` online ran every step green (939 tests, 82 scenarios, trace, both bundles)
  except the live half of `npm run contract`: the catalog's `unfoldingWord/en_obs-twl` v3 fails the contract (a
  TSV ingredient whose scope names no single book), which no file of this change touches. With the network
  refused, `npm run verify` is green end to end, `live: skipped, offline`.

## 2026-11-06 English inside the app (ON-5, decisions 105 and 106), sim, checks and a live fetch only

Node v22. Nothing ran on a phone, an emulator or a simulator, and no EAS or Gradle build ran. The expo-asset
adapter has never opened a carried archive on a device, no APK was built, so its size and its `native-code` line
(arm64-v8a and armeabi-v7a only) are unobserved, and the two device flows (`english-ready-offline.yaml`, the
rewritten `download-language.yaml`) have never run.

- **Scenarios:** `ON-5.english-ready-offline-on-first-launch`, `ON-5.removed-language-is-not-put-back`,
  `ON-5.failed-placement-fails-loudly` and `LA-7.catalog-update-replaces-a-bundled-release` pass. They were written
  before the code by an earlier session whose red runs were lost with its container, so their red is not recorded
  here. The stand-in case in `scripts/bundled/bundled.test.ts` (every stand-in its own bytes, because Metro keeps
  one asset per content hash and the first verify bundled 1 archive of 14) was observed red, then green.
- **Lock, live:** `npm run bundled:lock` against git.door43.org rewrote `content/bundled.lock.json` and
  `src/platform/bundled-archives.ts` byte for byte as committed: 14 archives for English, 70.9 MB, ULT, UST, tn,
  tq, tw, twl and ta at v91, `en_obs` v9 with its five helps, and the Image Pack built from `en_obs` v9 (37.8 MB).
- **Fetch, live:** `npm run bundled:fetch`: 14 archives fetched, verified by size, sha256 and the content contract,
  and placed offline in the sim with story 1 showing a picture, in 29 s. The archives unpack to 278.6 MB.
- **Bundle with the real archives:** `npm run bundle`: both exports pass and carry 14 zip assets.
- **Device CI follow-up (run 42306401519, Android):** the optional pass failed on both attempts. Observed in the
  logcat: the emulator's `livelock` watchdog killed `adbd` after an adb `sh` sat as a zombie for 600 s, which drops
  the Maestro driver; `download-language` was still waiting for Kiswahili (682 s and 573 s), and the two flows after
  it failed only because `adbd` was gone. At the search screenshot, a minute after launch, Story pictures were still
  offered as a download, so the carried Image Pack was not yet placed. `ON-5.another-language-after-the-carried-one`
  then reproduced in the sim, red: choosing a language while the carried pictures were being placed queued a catalog
  build of the Image Pack ahead of them. `installFromCatalog` now joins the placement for a carried pack still
  being placed; the scenario is green. That this is what held the emulator is inferred, not observed on a device.
  The Kiswahili wait is 480 s, under the watchdog, so a failure leaves a screenshot and the next flows run.
- **Device CI on 561db3b (run 42313856756, Android):** `english-ready-offline.yaml` passed (37 s) and the Arabic and
  reduced-blur flows passed, so the watchdog no longer cuts the pass short. `download-language` failed both passes
  after the full 480 s. Its failure screenshot shows Kiswahili installed: the row reads Offline, Story pictures read
  Offline, and storage lists Kiswahili at 209 KB. The flow waited on the Languages screen for the Home line
  "resources ready offline in Kiswahili", which only Home shows; choosing a language keeps Languages open, as it
  does on `main`. The flow now closes Languages before that wait. The rerun is not yet observed.
- **Device CI on c978893 (run for #115, Android and iOS):** on Android every flow passed on its first pass, among
  them `english-ready-offline` (41 s) and `download-language` (64 s). On iOS `english-ready-offline` failed once
  and passed once, and `download-language` passed once and failed once, both on the wait for "resources ready
  offline in English": the failure screenshots show Home reading "13 resources ready offline in en". English was
  placed, but every language name came from the catalog, which had not loaded, so Home showed the code. The Arabic
  flow failed both iOS passes on `"App language" is visible`, as it does on `main` (5c425e5), so it is not this
  change's. `ON-5.english-ready-offline-on-first-launch` now asserts the Home line names English offline: observed
  red, then green once `catalog.nameOf` falls back to the DCS names and then the built-in table. The iOS rerun is
  not yet observed.
- **Verify without the archives** (as CI runs it): `npm run verify` green with a private `TMPDIR`: 936 tests in
  100 files, 9 checks, 81 of 81 scenarios, trace 52 Must requirements with 0 unproven, 21 fixture burritos, both
  bundles with stand-ins and 14 carried archives, none from `sim/`. `knip` passes with and without the archives.

## 2026-11-05 Copy verses (#84) and the sheet on web, sim, checks and web shots only

Node v22. Nothing ran on a phone, an emulator or a simulator. The `expo-clipboard` adapter has never written to a
real clipboard, and the long press that extends a selection to a range has never been pressed on a touch screen;
the web shots press the Copy button once and never long-press a verse.

- **Red first:** `SH-4.copy-verses-with-reference`, copied into a clean checkout of `9e2646d`, failed with
  `study.copyReference is not a function`, then passed here. The port contract case for the clipboard fails, as
  intended, against a memory adapter wrapped to refuse multi-line text (`contract.test.ts`). The cases in
  `copy.test.ts`, `passage.test.ts` (`inSpan`), `usfm.test.ts` (the short book name) and the memory adapter test
  were written with the code and were not observed red on their own.
- **Dependency:** `expo-clipboard` ~57.0.2 (MIT). Its Android manifest, and the one in its prebuilt `.aar`, adds a
  non-exported file provider and no `uses-permission`; the `permissions` check passes.
- **Verify:** `npm run verify` green with a private `TMPDIR`: 919 tests in 99 files, 9 of 9 checks, 74 of 74
  scenarios, trace 51 Must requirements with 0 unproven, 21 fixture burritos, both bundles with no `sim/` module.
- **Web shots:** `npm run shots -- --only study-passage,study-copy --modes light,dark,reduced-blur` (with
  `TMPDIR=/tmp/claude-0`): 6 shots, no page error, 0 targets under 44 px, 0 text escaping its parent. The sheet
  now opens on web (the blank `study-passage` above came from `sendAccessibilityEvent`); after Copy it shows
  "Copied Ruth 1:16." and the reference-format chips. Not checked: rtl, ur, hi and large-text for these two shots.

## 2026-11-05 Study reading: chapter arrows, verse kept across readings, helps reopen (#83, #101, #82), sim, checks and web shots only

Node v22. Nothing ran on a phone, an emulator or a simulator. The scroll on a chapter change, the centred verse
after a reading switch (first, middle and last verse) and the reopened helps sheet are unverified on a device;
the web shots load each route once and never switch a reading or press an arrow.

- **Red first:** `ST-2.chapter-arrows-open-at-verse-one` failed with `landing` undefined for `RUT 1`, then passed
  once a chapter request lands on its first verse. Nine new cases in `passage.test.ts` (`scrollMove`,
  `scrollPlan`, `indexNear`, `middleOf`) failed before the functions existed; `opening.test.ts` failed on the
  missing module. The case for a landing moved by the last-read verse was written after that fix and passed on
  first run.
- **Verify:** `npm run verify` green with a private `TMPDIR`: 908 tests in 98 files, 73 of 73 scenarios, trace 51
  Must requirements with 0 unproven, 21 fixture burritos, both bundles.
- **Web shots:** `npm run shots -- --only study,study-passage,study-chapter` in all seven modes: 21 shots, 0
  targets under 44 px, 0 text escaping its parent. `study-passage` rendered blank in every mode with
  `sendAccessibilityEvent is not a function`: `GlassSheet` (from #104) calls it when the sheet opens, and
  react-native-web has no such function. This is in `src/shared/glass`, not changed here.
- **Copy verses (#84):** not built. `expo-clipboard` is not installed in the shared `node_modules`, and this round
  installs nothing; `docs/proposals/2026-11-05-copy-verses.md` records the plan.

## 2026-11-05 Stories contents (#81), sim, checks and web shots only

Node v22. Nothing ran on a phone, an emulator or a simulator. The contents list's scrolling of 50 rows, the story
pictures at thumbnail size from a real Image Pack, and the Home "Browse stories" button have not been seen on a device.

- **Red first:** `FO-2.contents-of-every-story` failed before the service had it (`formation.contents is not a
  function`). The `sim/corpus.test.ts` case for each story's first picture in `corpus.contents` failed before the
  corpus named it.
- **Found on the way:** the `provenance` check held every `contents.stories` entry to number and title only. It
  now admits `picture` and checks it as a sourced value with its licence, like a frame's `image`.
- **Verify:** `npm run verify` green with `TMPDIR` set to a private folder: 896 tests in 97 files, 9 checks,
  73 of 73 scenarios, trace 51 Must requirements with 0 unproven, 21 fixture burritos, both bundles.
- **Web shots:** `npm run shots -- --only formation-stories,formation,study-library,home` in light, dark, reduced
  blur, RTL, Urdu, Hindi and large text: 28 screenshots, 0 targets under 44 px, 0 text escaping its parent. The
  fixture pictures render as grey tiles, so real story art in a row is unseen. The Library's Open Bible Stories
  card sits below the first screen and is not in its shot, and the Home shot device has a group, so the empty
  formation card with "Browse stories" was not rendered. The no-language and not-downloaded states of the
  contents screen were not in any shot.

## 2026-11-05 Downloaded languages and their resources (#79, #80), sim, checks and web shots only

Node v22. Nothing ran on a phone, an emulator or a simulator. Pushing the new `/downloaded/...` routes from the
Languages modal, opening the DCS release page in the system browser, and VoiceOver or TalkBack on the short list's
row and its resources button are unverified on a device.

- **Red first:** `LA-5.downloaded-languages-switch-in-one-tap` and `LA-6.downloaded-resources-name-version-source`
  failed before the service had `downloaded`, `resources` and `resource` (`languages.downloaded is not a
  function`), then passed. The licence expectation was corrected once to the statement the fixture carries.
- **Verify:** `npm run verify` green with a private `TMPDIR`: 896 tests in 97 files, 9 checks, 74 of 74 scenarios,
  trace 51 Must requirements with 0 unproven, 21 fixture burritos, both bundles.
- **Web shots:** `npm run shots -- --only languages,languages-downloaded,languages-resource` in light, dark,
  reduced blur, RTL, Urdu, Hindi and large text: 21 screenshots, 0 targets under 44 px, 0 text escaping its parent.
  The shot device has one language, so the short list was seen with one row only; two rows and the switch were
  proven in the scenario, not in a shot. `TMPDIR` under the scratchpad made Chromium's socket path too long, so the
  shots ran with `TMPDIR=/tmp/claude-0` against the export the first run built.

## 2026-11-05 One story reader (#96, #88, #89, #97), sim, checks and web shots only

Node v22. Nothing ran on a phone, an emulator or a simulator: no Android SDK, Xcode or KVM in the sandbox. The
reader's audio, the picture download over a real connection and the `Image` scaling of 360px pictures are unverified
on a device.

- **Red first:** `FO-2.move-between-stories` and `ST-8.search-opens-the-story-reader` failed before the service
  existed (`formation.storyList is not a function`; the full-text hit carried no frame). `links.test.ts` failed
  on the new frame expectation. `sim/corpus.test.ts` failed on the kept intro question (`q000`). The
  non-English picture test and `sim/formation-service.test.ts` were written beside the code and passed on first run;
  they were not observed red.
- **Found on the way:** the DCS-shaped fixture's `front` story question row has an empty question and the guide in
  its response; intro rows with no question stay dropped.
- **Verify:** `npm run verify` green with `TMPDIR` set to a private folder: 842 tests, 9 checks, 65 of 65
  scenarios, trace 51 Must requirements with 0 unproven, 21 fixture burritos, both bundles. With the shared `/tmp`
  the bundle step failed on another worktree's cached `app/study/story` route (Metro's cache is shared between
  worktrees on this machine), not on this branch.
- **Web shots:** `npm run shots -- --only formation-story,formation-session,formation-session-end` in light, dark,
  reduced blur, RTL, Urdu, Hindi and large text: 18 screenshots, 0 targets under 44 px, 0 text escaping its parent,
  after moving the story step to a text button only where a neighbouring story exists. The missing-picture notice
  in the picture well was not in any shot (the shot device has the pictures) and has not been seen rendered.
- **Review follow-up:** `corpus.storyOpened` (red first in `sim/corpus.test.ts`), `formation.absence` for a story
  number the language lacks (red first in `sim/formation-service.test.ts`), and anchoring folded like the index
  (red first in `sim/corpus-dcs.test.ts`: `tenebres` matched `ténèbres` but carried no frame). `npm run verify`
  green: 845 tests, 9 checks, 65 of 65 scenarios, trace 0 unproven, both bundles. The story-not-found state was not
  rendered in a shot in any mode.
- **Image Pack with the first language (owner decision, #97):** `LA-3.first-language-brings-the-pictures` failed
  first on the Languages size line, then passed. `LA-1`, `ON-3`, `SE-1` and `ST-10` were updated for the pictures
  that now follow the first language. `npm run verify` green: 848 tests, 9 checks, 66 of 66 scenarios, trace 0
  unproven, both bundles. Not verified: the 31 MB figure against the CDN (unreachable from the sandbox), the longer
  Languages row and the pictures progress on Home in any shot, and the download on a phone.

## 2026-11-05 Training table of contents and virtualised lists (#85, #87), sim, checks and web shots only

Node v22.22.2. Nothing ran on a phone, an emulator or a simulator in this entry, so scrolling speed on a low-end
Android phone (#85 definition of done) is not measured, and the native blur is not seen.

- **Corpus test first:** `sim/corpus.test.ts` "corpus academy contents (FO-1)" imports a Translation Academy with a
  nested `toc.yaml` and five manuals. It failed before the change: the manuals came in ingredient order
  (`checking`, `drafting`, `intro`, `process`, `translate`), so the inference in #87 that the order is alphabetical
  holds for this fixture. It passes with the tree kept, the manuals ordered Introduction, Process, Translate,
  Checking and then the rest, and the article missing from the contents at the end of its manual.
- **FO-1 scenario:** extended with the outline's sections; red before `trainingOutlineOf` built them, green after.
  Lesson numbers still run 1..N through the course in the order `contents.academy` gives, which is what Training
  sessions and group positions use.
- **Web shots:** `npm run shots -- --only formation-training,formation-manual,languages,study-library --modes
  light,dark,reduced-blur` rendered 12 shots with no target under 44 px and no text escaping its box. Seen: the
  Training page lists the fixture's one manual with its lesson count; the manual page lists its three lessons as
  flat rows; the language list scrolls with the sections after it. The fixture's flat contents show no section
  headings, so a nested contents was seen only in the test, not on screen. The web harness renders the memory
  adapters through react-native-web, not the native blur.
- **Verify:** `npm run verify` green: 837 tests, 9 checks, 63 of 63 scenarios, 21 fixture burritos, both bundles.
- **Review follow-up, manual not found:** `parts/course.test.ts` (FO-1) failed before `manualStateOf` existed and
  passes after; a route naming no manual now says the manual cannot be found with a Go to Training button, seen in
  the `formation-manual-missing` web shot in light, dark and reduced-blur.

## 2026-11-05 Full-text index state, Search toggle and keyboard-aware scaffold (#98, #95, #99 and #85 Search parts)

Node v22.23.4. Nothing ran on a phone, an emulator or a simulator in this entry. The keyboard handling, the Search
list and the Settings and Search index rows were not rendered: `npm run shots` failed in this sandbox before
rendering (the web export resolved routes from another worktree through the shared Metro cache), so light, dark,
reduced-blur, RTL and the largest text size were not checked on these screens.

- **Red first:** the five new ST-9 scenarios failed before the change: `ST-9.a` `corpus.indexState is not a
  function`; `ST-9.b` the language list was strings, not states; `ST-9.c` `the later language is wanted too`;
  `ST-9.d` `settings.onFullText is not a function`; `ST-9.e` `study.fullTextIndex is not a function`.
  `src/shared/ui/keyboardInset.test.ts` failed with `Cannot find module './keyboardInset'`.
- **Green:** all six ST-9 scenarios pass, and the six keyboard inset tests (FO-6) pass.
- **Verify:** `npm run verify` green: 92 test files, 847 tests, 9 checks, 68 of 68 scenarios, 21 fixture burritos
  (live contract skipped, offline), both bundles.
- **Not verified:** that `keyboardWillChangeFrame` and `keyboardDidShow` report the keyboard top this hook expects
  on Android edge to edge and on iOS; that the notes field and the line being typed stay above the keyboard; that
  the dock and the floating footer hide while typing; the `SectionList` scroll on a low-end phone. Each needs a
  device run.
- **Review follow-up:** a wanted index left unbuilt is queued again on start, so after a restart it reads
  `waiting`, then `built` or `failed` with Try again (`ST-9.f`, red first: `a wanted index is never off after a
  restart`); turning indexes on settles every language and records a write that fails as that language's failure
  (corpus test red first: the promise rejected); the keyboard reveal clamps to the scrollable range and reads the
  offset from a throttled `onScroll` (four new pure tests, not run on a device); `search.fullText.inSettings`
  removed after a grep found no reference. `npm run verify` green: 92 test files, 853 tests, 9 checks, 69 of 69
  scenarios, 21 fixture burritos, both bundles.

## 2026-11-05 Study helps sheet, note focus and chapter-change progress (#90, #91, part of #99), Node only

Node v22.22.2. Nothing ran on a phone, an emulator, a simulator or the web harness in this entry. The sheet's
drag, its focus move, TalkBack and VoiceOver, Android Back, the largest text size, right to left, Reduce Motion,
light, dark and reduced-blur, and whether a tap on a note's "Show in the verse" now reaches its handler on
Android and iOS are all unverified.

- **Red first:** `src/features/study/screens/parts/passage.test.ts` (help keys qualified by resource, no
  first-note fallback, the not-found placement) and `src/shared/glass/sheet.test.ts` (peek, drag, settle) failed
  before the code existed: 5 failed, and the sheet suite could not import.
- **Corpus:** the three-note verse in `src/lib/corpus/alignment.test.ts` and the extended ST-2 scenario (m003 on
  the second "and", m004, and m005 that the text does not hold) passed on their first run. The corpus already
  placed each quote; this supports the issue's inference that #91 is in the screen, not in `attachQuote`.
- **Verify:** `npm run verify` green: 848 tests, 9 checks, 63 of 63 scenarios, 21 fixture burritos, both
  bundles; the live contract was skipped offline.
- **Review follow-up:** a request that names a verse selects it again, so the sheet opens at peek on a verse
  reached from a search hit, a note link or a Home bookmark; `requestedVerse` in `parts/passage.test.ts` failed
  first (3 failed) and then passed. The expanded detent hiding the verse list is recorded as a design question in
  the proposal. Not run on a device.

## 2026-11-05 Loading feedback (#99, #86), tests and checks only

Node v22. Nothing ran on a phone, an emulator or a simulator, and no screen was rendered: light, dark,
reduced-blur and Reduce Motion modes are not checked, and the sim has no slowed-adapter run (`PERF_LATENCY_MS`) of
the six gaps in #99.

- **Red first:** `src/shared/ui/useAsyncValue.test.ts` (loading from each request until it or a newer one settles,
  known value kept), `src/features/study/screens/parts/loader.test.ts` (loading on reload, off on settle, failure
  and cancel; stale value kept) and the wave case in `src/shared/glass/geometry.test.ts` failed (`isLoading is not
  a function`, `Cannot find module './loader'`, `waveDelays is not a function`) before the code, and pass after.
- **Verify:** `npm run verify` green: 842 tests, 9 checks, 63 of 63 scenarios, 21 fixture burritos, both bundles.
  The live contract was skipped offline.
- **Not verified:** the `DotRing` wave on the native driver (seven `Animated.View` layers, delayed loops), the
  `ReloadVeil` over Library and Article, the Home and Share loaders, and the `ResultRow` busy pulse. All need a
  phone and the three visual modes.
- **Review follow-up:** polled re-reads in `useAsyncValue` and focus re-reads in `useLoaded` are now quiet (no
  `loading`, no veil, no announcement); the new cases in both test files failed first (`expected true to be false`,
  `loading: true` where `false` was expected) and pass after. `docs/exceptions.md` records the `DotRing` drift.

## 2026-11-05 Decision proposals for #92, #93, #94 and #100, docs only

Node v22.22.2. Four proposals under `docs/proposals/2026-11-05-*.md`, each awaiting the requirements owner; no
code, no PRD decision-log row (no decision is taken yet). Every file and line they cite was read on `main` at
d53a075.

- **Verify:** `npm run verify` green: 836 tests, 9 checks, 63 of 63 scenarios, 21 fixture burritos, both
  bundles. The live contract was skipped, offline.
- **Not verified:** nothing in the proposals ran on a phone. The APK figures in the performance proposal come
  from issue #100 (measured from `unfoldingWord-v0.0.2-native-unzip.1.apk`), not from a run in this entry.
- **Decisions, follow-up:** the owner approved the recommended option of every question on 2026-11-05 ("Go with
  your suggestions above"). Decision-log rows 98 to 103 and ADR 0014 record them, with rows 102 and 103 for the
  Training renumbering (#105) and the Image Pack with the first language (#107). No code changed.

## 2026-10-20 P2 native unzip, sim and checks only

Node v22.22.2. Nothing ran on a phone, an emulator or a simulator in this entry, and the Kotlin and Swift in
`modules/uw-archive/` have not been compiled: the sandbox has no Android SDK, no Xcode and no KVM. The device CI on
the PR is their first build and first run.

- **Contract:** the new Files case (`extracts an archive into a directory ...`) passes on the memory adapter. It
  failed with the adapter's path check disabled (`../escape.txt leaves the device root`) and with its byte limit
  disabled (`expected "archive-too-large", got "extracted"`); both were restored.
- **Streaming test:** `sim/packs-streaming.test.ts` still bounds every read of the archive and every write the
  kernel makes, and now also requires the burrito's files to arrive through `extract`.
- **Verify:** `npm run verify` green: 836 tests, 9 checks, 63 of 63 scenarios, 21 fixture burritos, both bundles.
- **Live contract on CI, first push:** `verify` run 39473993686 failed: en_obs, en_ta, en_tw, the Indonesian
  equivalents and the Image Pack ended in `files.not-found`. Their archives carry a `LICENSE.md` beside
  `metadata.json` as well as in `ingredients/`; unpack removed the outer one and then read it as a licence.
  `sim/unpack.test.ts` reproduced it red and passes with kept files read only from the burrito's own files.
- **Device CI on 2349841:** `android` green: the Kotlin module compiled and every flow passed, the English download
  waited 72 s (67 s before this PR, so no gain measured on the emulator). `ios`: the Swift compiled, the link failed
  with `ld: framework 'Compression' not found`; Compression is `libcompression`, so the podspec names it in
  `libraries`.
- **Review on 2349841 (jag3773):** host-side Swift probes showed the DEFLATE loop refusing valid entries
  (`en_ult` v91 `1CO.usfm`; 200000 bytes of `a`) because it gave up when the last input was consumed with output
  still buffered, and the central directory read into one buffer of the size the archive claims. The loop now
  finalizes with no input until `COMPRESSION_STATUS_END`, refusing only when a call makes no progress, and the
  directory is read record by record within its claimed range. Neither change has been compiled here; the iOS
  device CI and its English download flow are the check. The memory contract gained a 200000-byte entry.
- **Device CI on fa2d953:** `android` and `ios` green. iOS: the Swift module compiled and linked, and the English
  download flow passed twice, waiting 47 s and 46 s for the language pack (94 s before this PR). Android waited
  23 s here and 72 s on 2349841 with the same Kotlin, so the emulator figure is noise, not a measurement. The iOS
  large-text and right-to-left flows, which are optional, failed as they do on `main` (#73). Release run
  39479789907 built `unfoldingWord-v0.0.2-native-unzip.1.apk` on EAS from 2349841; no phone run is recorded yet.
- **Not verified:** zip-slip, limits and unreadable archives on either native implementation; the iOS
  central-directory reader against DCS archives; any device timing. Those come from the device CI and the APK.

## 2026-10-20 P1 install and screen speed, measured in the sim and on Hermes

Node v22.22.2 and Hermes 0.13.0 (`hermes-cli-linux` from the facebook/hermes release, set as `HERMES`). Nothing ran
on a phone, an emulator or a simulator in this entry. The sandbox has no KVM; the device CI on the PR is the first
native run.

- **Harness:** `npm run perf` serves an English-size pack (11 resources, 237.2 MB on the phone, the live English
  pack measures 228.5 MB) and a 414-release, 198-language catalog to a sim device. `npm run perf:engines` times the
  hot functions on one English-size book and archive on Node and Hermes.
- **Hermes against Node, before:** MD5 of the literal text (83 MB) 1443 ms on Node and 15696 ms on Hermes (x10.9).
  Unzip 2685 and 4427 ms (x1.6). Parsing Psalms 311 and 484 ms (x1.6). One book of notes 24 and 77 ms (x3.3).
- **Install, Node, wall and CPU:** 11 resources in 10.0 s wall, 10.7 s user CPU. The memory adapter still hashes in
  JavaScript, which the device no longer does (`File.md5`), so the sim's CPU figure is not the phone's. An earlier
  draft of this entry subtracted summed port durations from wall time; those durations overlap and nest, so that
  figure is withdrawn (review on #77).
- **Downloads overlapping unpacking:** with every download held 1.5 s (`PERF_LATENCY_MS=1500`), the install takes
  16.1 s with two archives downloading ahead and 27.6 s with none.
- **Scripts:** with words and notes rewritten into Arabic, Devanagari or Han letters (`PERF_SCRIPT`), the pack is
  258.5 to 279.9 MB and installs in 10.8 to 11.5 s. Psalms 119 opens in 27 to 48 ms first and about 1 ms warm,
  and five chapters forward in Psalms take 15 ms after the book's chapter index is built, against 114 ms before it.
  `sim/chapter-helps.test.ts` covers Hindi, Arabic and Chinese notes in current, legacy and quoted tables.
- **Screen calls, Node, first and warm:**

  | Call | Before | After |
  |---|---|---|
  | `study.passage PSA 119` | 278 / 14 ms | 20 / 0.8 ms |
  | `study.open` | 24 / 13 ms | 7 / 1.4 ms |
  | `home.download` | 20 / 6.3 ms | 1.3 / 0.3 ms |
  | `home.header` | 5.6 / 3.0 ms | 0.2 / 0 ms |
  | `languages.list` | 34 / 18 ms | 19 / 1.3 ms |
  | `languages.overline` | 5.2 / 5.0 ms | 0.2 / 0 ms |
  | `formation.tracks` | 89 / 15 ms | 85 / 0.6 ms |
  | `study.languageName` | 1.9 / 1.7 ms | 0.1 / 0 ms |

- **Readiness, reproduced on the CI emulator before the fix:** run 37827082712 (`android`, optional pass) reached
  "resources ready offline" and then failed `"Next chapter" is visible` after 60 s: Home reported complete while
  corpus ingest was still running and Study never reloaded. `sim/ready-to-read.test.ts` reproduces it and passes
  after the fix.
- **Device CI on 8b8df5a (run 118749618966 android, 118749618259 ios):** the English download from the live catalog
  waited 67 s for the pack on the Android emulator and 94 s on the iOS simulator (`flow-times.sh`). On `main`
  (run 37827082712) the same Android flow took 5 min 2 s and failed after the download, because Study showed nothing
  to read. On iOS the optional and large-text flows fail both passes, as they do on `main` (#73).
- `npm run verify` green: 834 tests, 63 scenarios, 51 Must requirements traced, both bundles.

## 2026-10-05 Q1 product and QA review against the PRD: twenty findings fixed, driven in the web harness

Node v22.22.0. Nothing ran on a phone, an emulator or a simulator: the sandbox has no KVM and no CPU
virtualization, and dl.google.com answers nothing, so no Android SDK or emulator could be installed. Every
screen claim below comes from the web render harness (ADR 0008) in Chromium, and every behaviour claim from
the sim.

- **The review.** Each Must requirement in PRD sections 7 to 13 was compared with the code, its scenario and its
  strings. Twenty misalignments were found where a scenario proved a kernel fact the screen did not show, or
  proved a narrower proxy than the requirement: ST-1, ST-2, ST-3, ST-4, ST-5, ST-6, ST-7, ST-10, HO-5, ON-2,
  ON-3, SE-1, FO-1, FO-2, FO-3, FO-4, FO-5, LA-1, PA-2, PA-6 and PRD 10.1, 10.2. GitHub refused issue creation
  from this session (403), so the findings were fixed directly; the list is in the pull request.
- **Red first.** Each extended scenario was observed red before its fix: ST-1 (`'3JN 1:2' !== '3JN 1'`), ST-3,
  ST-4, ST-5, ST-7, HO-5 (the view lacked `label`, `detail` and `failure`), ON-2 (`undefined` instead of
  `http.offline` on Home), ON-4 (the Settings name field lacked `importantForAutofill` and `textContentType`),
  FO-1 (`trainingOutline is not a function`), FO-3, FO-4 (`session: 2` instead of `3`), FO-5 (`study-questions`
  missing from the outline with English alongside), LA-1 (`emptyCause is not a function`), HO-7, PA-2, PA-6.
- **Found by driving the app, not by the sim.** A Playwright script drove the real screens over the memory
  adapters (onboarding, Home, Study with verse taps and bookmarks, the library, the originals, Formation
  sessions with and without the five movements, the Training outline, the move-the-group confirm, Languages,
  Settings, About and the impact story), in light and dark. It found four defects the extended scenarios had
  not: choosing the Hebrew text did nothing when Study opened at its last-read place (`open()` ignored the
  request), the library's Five movements card could not install the formation row, "Continue in English" on a
  fresh phone failed with `pack.empty-plan` because no catalog had been fetched and Home showed nothing wrong,
  and Home never redrew its download card when a pack landed in the background (Home listened to preferences
  and bookmarks only). An adversarial read of the diff found seven more, all fixed: the original-text view was a
  dead end for a language with no text, every verse tap re-assembled the chapter and journaled an event, the
  Home count over-counted during an update, the Training outline could split a manual in two, its empty state
  misreported the cause, the Languages count and size disagreed, and the move prompt appeared after a failed
  start. Each fix has a scenario or test: ON-2 (cold phone, cold offline phone), ST-7 (`open({ original })`),
  ST-5 (the card downloads the formation row through the service), `sim/packs.test.ts` (`packs.onChange`).
- **Decisions taken, recorded in the PRD decision log row 97 and the scenarios:** the invitation needs a United
  States time zone and a locale region that is US or unknown; last-read and bookmarks are at the verse; Play
  never moves a group without a one-sentence confirm; the Languages count is what the language pack offers;
  the Library header counts resource types.
- **Strings.** 21 keys added and 9 reworded in English and drafted in the 15 locales (`docs/strings-review.md`);
  `impact.securityNote`, `formation.coverage.questions` and `study.audio.streaming` removed everywhere.
  `strings` check: 491 keys in 16 locales, each 491/491.
- **Render harness.** `npm run shots`: 182 screenshots across light, dark, reduced blur, RTL, Urdu, Hindi and
  large text; 0 text boxes escaping their parent; 39 targets under 44 px, all inline links exempt under decision
  86; no page errors. The driven flows logged no page errors either; the only console output is React Native
  Web's `useNativeDriver` warning.
- **`npm run verify` green** on the final tree (822 tests, 63 scenarios, 51 Must requirements traced, 21 fixture
  burritos, both bundles clean of sim code). The live contract step was skipped: git.door43.org answers 403
  from this sandbox.
- **Device CI, first run on the branch (PR #74, run 37345844271).** `verify`, `shots` and `android` passed.
  `ios` failed twice on the Settings and Languages flows with "Theme" and "Search languages" not visible,
  while the failure screenshots show Home intact and, for Languages, the modal open with the search field on
  screen; Maestro's hierarchy at each failure was empty below the root. The cause is the fix above: on `main`
  a fresh phone never downloaded English in CI (the `pack.empty-plan` path), so Home sat idle; now the real
  English install runs during every flow, and on the software-rendered simulator the progress card updating
  every second kept XCTest from taking the view snapshot. `device/ci/ios.sh` now points the content hosts at
  the runner for the required `main` pass only (`device/README.md`); the Android emulator passed with the
  download running and is left online. The "{size} so far" line was removed from the installing card: its
  bytes mixed downloaded and unpacked sizes and read "174 MB so far" for a 41 MB download in the iOS run.
- **Not verified:** any phone render (light, dark, reduced blur, RTL, dynamic type), VoiceOver and TalkBack on
  the new Training rows, the move confirm and the no-chapter audio state. Whether the UI stays responsive on
  a real iPhone during a language pack install is the first thing to check on a phone.

## 2026-09-30 D3 first device CI run of the v1.1.0 checks (#65)

The first GitHub Actions run of the device workflow on this branch (run 36775488208, job `android`) built the
release APK and passed the main pass. It failed on `scripts/apk-permissions.ts`:
`android.permission.WAKE_LOCK is in the APK and neither admitted in scripts/checks/android-permissions.ts nor blocked in app.config.ts`.
The same permission is in the APK built for #67 (run 36773826225, `Merged manifest permissions`), so it was already
shipping and the new check caught it. `expo-audio`'s own manifest declares only `MODIFY_AUDIO_SETTINGS`, so a Maven
dependency merges it in. The sandbox cannot fetch Google Maven AARs (dl.google.com answers 403), so which dependency
is not verified. `device/ci/apk-report.sh` now prints the manifest-merger report's source for each permission.

- `WAKE_LOCK` is admitted rather than blocked. It is a normal install-time permission: no prompt and no data. Blocking
  it without knowing the library that acquires a wake lock risks a `SecurityException` at runtime.
- Replaying the check on that run's permission dump: before the change `FAIL` with the line above, after it
  `apk permissions: pass for a store build of org.unfoldingword.app; 6 merged permissions`.
- The large-text flow (optional) failed both passes on `"Choose your language" is visible`. The failure
  screenshot shows the welcome at font scale 2.0 with the tagline filling the screen and the heading below the fold.
  The flow now waits for the tagline and scrolls to the controls, as it already did for `Continue in English`.
  Not yet rerun.
- The optional `download-language` flow failed both passes on `"Next chapter" is visible`. It stays optional (#73).
- `npm run verify` green locally.

## 2026-09-30 D2 v1.1.0 checks, lint layers and device CI (#23, #31, #32, #33, #65)

Node v22.22.2. Nothing ran on a phone, an emulator or a simulator: the sandbox has no KVM and no Xcode, and the
device workflow was not run in GitHub Actions (not pushed).

- Red first, each observed before its fix:
  - #23: with the `ws` entry removed from `scripts/checks/sockets-admitted.ts`, `npm run checks` failed with
    "ws can open a connection itself (WebSocket, node socket) and is not admitted". Green: 529 production
    packages scanned (22918 files), 56 can open a connection, each admitted with a reason.
  - #31: ten new boundary cases in `scripts/eslint/boundaries.test.ts` (`@lib/ports`, `@lib/transfer/protocol`,
    `@lib/packs/packs`, `@lib/packs/store` as value and type, `@lib/strings/strings`, `@lib/network`, `written`
    and `defineModule` as values, `@lib/kernel/extra`) failed; with the layer in place, 48 imports in feature
    files failed lint until they moved to `@lib/<module>/types`.
  - #32: the two new `owns.test.ts` cases failed (`nonLiteralTargetsIn is not a function`); with the check wired,
    removing the `corpus/fulltext.ts` entry failed with "writes a table named by table, not a literal".
  - #33: the two new `strings.test.ts` cases failed; with the scan widened, `export const strayCopy = 'Your
    language is ready'` appended to `about/service.ts` failed the check. The first widened run found 27 false
    hits (URLs, preference keys, a route and an SVG path), removed by treating addresses and preference keys as
    names and requiring a two-letter word.
  - #65: the architecture check with the event count set to 42 and `PackRemoved` dropped failed with both
    findings; `scripts/apk-permissions.ts` on a sample dump with `ACCESS_WIFI_STATE` added exited 1; `npm run
    bundle` with the gate forced to `drafts` and `UW_LOCALE_GATE` in the `apk` profile failed with both findings.
- #65 device CI: AVD, Maestro and CocoaPods caches, a push-to-main trigger to seed them, `reduced-blur.yaml` and
  `rtl.yaml` (optional) and `large-text.yaml` (its own pass), passes as arguments to `android.sh` and `ios.sh`,
  the APK permissions diff as the Android job's last step, the drafts gate for the CI build
  (`docs/proposals/2026-09-30-ci-drafts-gate.md`). Checked here: `bash -n` on every script, a YAML parse of the
  workflow and every flow, and `android.sh optional large-text` against a stubbed `adb` and `maestro` (both
  passes ran, `font_scale` set and reset, the failing pass retried once and reported).
- `npm run verify` green: 786 tests in 81 files, 9 checks, 58 scenarios, trace 51 Must (50 by scenario, SE-2 by
  test), 21 fixture burritos, bundle locale gate pass, both native bundles free of `sim/`, `scripts/`, sql.js
  and react-native-web; the live contract step skipped offline.
- Not verified: any device flow, cache or step of `device.yml` in GitHub Actions; the APK permissions diff on a
  real APK (the first run may fail on a permission a Maven dependency merges, which is its purpose); that
  `expo-constants` reads `extra.localeGate` in a release build (INFERRED from how Expo embeds the config);
  the RTL flow's reload landing on Home, and the Maestro selectors of the three new flows.

## 2026-09-30 A content for v1.1.0 (#19, #22, #24, #28, #63)

Node v22.22.2. Nothing ran on a phone, and nothing here reached git.door43.org or cdn.door43.org (HTTP 403
from this sandbox), so no live release was read, built or measured.

- Red first, each observed failing before its change and green after:
  - #28: a corpus test asserting `kernel.corpus` offers neither `ingest` nor `drop` failed ("expected [ Array(21) ]
    to not include 'ingest'"). Callers grepped in `src`, `sim`, `scripts` and `app`: only `sim/corpus.test.ts` and
    ST-4, now on `packs.remove` and the start reconcile.
  - #19: two `usfm.test.ts` cases (Matthew 5:11 with `\fr`, `\fqa`, a cross reference and an endnote; the aligned
    fixture verse) failed with `footnotes` undefined.
  - #22: `SH-3.replacing-a-catalog-pack-asks-first` failed at its first assertion (`source` undefined on the
    installed burrito); it now proves a forged file and a forged peer offer each ask, decline, confirm through the
    Languages and transfer services, the same commit installs without asking, and Storage and the Licence page
    name the source.
  - #24: DX-2 on a UTC+3 clock with opens at 23:30 and 00:10 local failed with "the left-out file keeps each time
    only to its UTC day"; with the times rounded but the old playback clock it failed again with "the days of use
    come back whole", because two opens then share one `at`; both green after the playback clock matched each
    `AppOpened` by its place.
  - #63 story audio: FO-3 installing the `qaa_obs` Audio Pack failed with the session audio `not-available`.
  - #63 Word Links: LA-6 asserting no empty directory under the Word Links root failed listing
    `ingredients/payload/` and `payload/kt/`.
  - #63 attachment: a corpus test asserting a passage reads nothing from disk after a count over every book failed
    with the Ruth tables read again.
  - #63 Image Pack: a streaming test failed with `items` absent ("none none ...") and with the stories archive
    read whole.
- #63 Audio port: `AudioSource` is a file only; ST-4, `sim/player.test.ts` and `sim/kernel-reactions.test.ts` lost
  their stream cases. Renames `unpinnedFlavors` and `telemetryFolds` are pure renames, typechecked and tested.
- #63 helps panel: the verse list now shares the height with the helps panel (`helpsShare`). Typechecked and
  linted only; no screenshot or phone looked at it.
- `npm run verify` green: 757 tests in 77 files, 8 checks (strings 468 keys in 16 locales), 59 scenarios, trace 51
  Must (50 by scenario, SE-2 by test), 21 fixture burritos, both native bundles free of `sim/`, `scripts/`, sql.js
  and react-native-web; the live contract step skipped offline (HTTP 403).
- Not verified: anything on a phone; the web shots of the changed screens (Study helps panel, Languages import and
  Storage, Licence, transfer receive); the Image Pack build and note attachment on the live `en_obs` and `en_tn`;
  the nine new keys drafted in fifteen locales (AI-drafted, `docs/strings-review.md`); migration
  `0007-pack-burrito-source` on a phone database with packs installed (proven only on the sim's SQLite).
- Deferred: #63 "word order from the originals" (reasons in the final report).

## 2026-09-30 M11 merge of C1 and C2 onto B, and the Settings refusal in place (#37, #41, #62, #61, #42)

Node v22.22.2; Chromium through playwright-core for the shots. Nothing ran on a phone.

- C1 and C2 cherry-picked onto the B branch. Conflicts only in `ArticleScreen.tsx` imports (C1's `directionOf`
  and C2's `Notice`, both kept), the decision log (C1 and C2 rows renumbered 84 to 88 after B's 78 to 83),
  this tracker and `docs/strings-review.md` (every section kept). C2's scenario renamed `DX-1.c` so it no longer
  shares the `DX-1.b` prefix with B's start-fault scenario. B's new strings pass C2's one-sentence check as
  written.
- #61 Settings: a `false` from a settings `set*` call now shows `failure.kv.io` as a Notice inside the card of
  the control that failed, and the theme choice moves only after its write succeeds. The service already
  returned `false`, so the new asserts in `DX-1.c-refused-preference-write` (reduced blur and reduced motion
  refused, appearance unchanged) were green before the screen change; there was no service-level red.
- `npm run verify` green: 777 tests in 84 files, 8 checks, 62 scenarios, trace 51 Must, 21 fixture burritos,
  both native bundles clean. `npm run shots`: "182 screenshots and the contact sheet in shots/; 39 targets
  under 44 px counting hit slop, 0 text boxes escaping their parent". Settings seen in light, dark and rtl,
  Home and Study in large-text.
- Not verified: the Settings refusal Notices rendered (no shots mode refuses key-value writes), and anything on
  a phone.

## 2026-09-30 C2 refused writes in place, preference write order, one-sentence copy (#61, #42)

Node v22.22.2; Chromium through playwright-core for the shots. Nothing ran on a phone, and nothing here
reached git.door43.org.

- Red first:
  - #61: `DX-1.c-refused-preference-write` failed on "a refused write reports that it did not save"
    (`true !== false`), its journal showing `PreferenceChanged home.theme light` before the `Failure kv.io`.
    Green once Preferences wrote first. Its added assertion that Home's theme toggle returns
    `{ ok: false, code: 'kv.io' }` failed before `toggleTheme` returned `Written<Scheme>`.
  - #42: the voice-rules test for two sentences failed, then `npm run checks` failed listing 56 English
    strings in 55 keys and every locale's drafts of them; after the rewrite it passes with none.
- `npm run sim -- all`: 59 scenarios, 59 passed. `npm run shots -- --only
  home,study-passage,study-article,languages,share,transfer --modes light,dark,reduced-blur`: 18 screenshots,
  0 text boxes escaping their parent; the small-target notes are the ones already there.
- Not verified: no shot shows a failure notice, because the web harness has no way to refuse a write or a
  read; the notices were checked by type and lint only. The fifteen locale drafts are an AI agent's and
  unreviewed. Nothing ran on a phone.

## 2026-09-30 C1 shared UI structure and design fidelity for v1.1.0 (#37, #41, #62)

Node v22.22.2; Chromium through playwright-core 1.56.1 for the shots. Nothing ran on a phone.

- Red first: `src/shared/glass/recoil.test.ts` and `src/features/study/screens/parts/touchExtent.test.ts` failed
  with no module behind them before `recoil.ts` and `touchExtent.ts` existed. `src/shared/ui/headerTitle.test.ts`
  was written with the header change, not before it; the red for #37 is the old code itself (the shared `Header`
  set a back-control title at 28 px, the feature copies at 19 px). The red for the targets is the shots count
  below, taken on main before any edit.
- `npm run shots` before (be4f785): "182 screenshots and the contact sheet in shots/; 173 targets under 44 px
  counting hit slop, 0 text boxes escaping their parent". After: "182 screenshots ...; 39 targets under 44 px
  counting hit slop, 0 text boxes escaping their parent". Every one of the 39 is a link inline in a sentence
  (Study articles and notes); React Native's `Text` takes no hit slop, so they stay (PRD decision 86).
- Looked at with Read: settings in rtl (the back chevron now points outward on the right; the first run showed
  an empty circle because a transform on the SVG itself does not render on web, so the mirrored glyph is wrapped
  in a View), settings dark, about reduced-blur (brand header, 900 at 24 px), study ur (Study's labels in
  Nastaliq, the chapter chevrons mirrored), study-library hi, formation-session light (centred 17 px title, dense
  aurora), formation-session-end large-text, home large-text (the Formation card stacks its tile above the text).
- Request for Claude Design (issue #62, not done here, `design-system/` is not edited in code): tokens for the
  Nastaliq line height (the `urdu: 2` factor in `scriptLineHeights`) and for the no-tracking rule in script faces,
  both still literals in `src/shared/theme/createTheme.ts`.
- `npm run verify` green: 759 tests in 80 files, 58 scenarios, trace 51 Must, 21 fixture burritos, both native bundles clean.
- Not verified: anything on a phone, including the recoil and the DotRing under Reduce Motion, the hit slop of
  the Study choice pills and the mirrored icons with `I18nManager.isRTL` after the direction reload.
  Seen in large-text and left alone: "Play and discuss" overflows its button in the session dock.

## 2026-09-30 B v1.1.0 transport and telemetry (#21, #64, #52)

Node v22.22.2. Nothing ran on a phone, no Swift or Kotlin was compiled (no toolchain in this sandbox), and
nothing reached git.door43.org (HTTP 403 from this sandbox).

- Red first:
  - #21: `SH-1.receiver-checks-space-before-chunks` failed with `'files.no-space'` where `'pack.no-space'` was
    expected, after six `TransferProgressed` events had written chunks; green once the receiver compares free
    space with the plan's total before the loop.
  - #64 pairing code: `SH-1.receiver-proves-the-code` and `SH-1.transfer-ios-to-android-and-back` each failed
    once they asserted six digits (the run printed only the failure count, not the assertion); green at six digits.
  - #64 installer hand-off: `SH-2.receiver-opens-the-installer` failed with `'TransferCompleted'` where
    `'AppInstallerOpened'` was expected as the last event; green once `installApp()` journals it.
  - #64 start faults: `DX-1.b-start-fault-is-a-failure` failed to load (`@lib/faults` missing), and
    `src/platform/backup.test.ts` failed three cases asserting `step: 'backup'`; both green after the change.
  - #52: `SE-1.privacy-counts-leave-as-leaving` failed to load (`contentHosts` not exported), then on the
    privacy summary (`'Nothing leaves this phone that you did not choose to send.'` where the sending copy was
    expected); green once the service reads `telemetry.sending()`.
  - Not observed red separately: `plugins/system-prompts/index.test.ts` was written with its module in one step.
    `plugins/privacy-manifest/index.test.ts` failed to load before its module existed.
- #64 local network prompt: `npx expo config --type prebuild` first failed with ERR_MODULE_NOT_FOUND for
  `src/lib/strings/table` (the config loader is native ESM and the string tables import without extensions);
  the plugin now loads them through `tsx/cjs/api`. `expo prebuild --platform ios --no-install` then wrote
  `ios/unfoldingWord/Supporting/en.lproj/InfoPlist.strings` with the English sentence and added it to the Xcode
  project; with no locale signed off, only English is written. The generated `ios/` was removed afterwards.
- #52: `expo config` prints `NSPrivacyCollectedDataTypes: []` while `telemetryEndpoint` is unset.
- `npm run verify` green: 768 tests in 81 files, 8 checks (strings: 463 keys in 16 locales), 61 scenarios, trace
  51 Must (50 by scenario, SE-2 by test), 21 fixture burritos, both native bundles free of `sim/`, `scripts/`,
  sql.js and react-native-web; the live contract step skipped offline (HTTP 403).
- Not verified: the `dns_sd` discovery in `modules/uw-radio/ios/UwRadioModule.swift` (not compiled; the device CI
  builds it after push), any transfer between phones, the installer hand-off on Android, the iOS local network
  prompt in any language on an iPhone, the platform Http adapter's `POST` (no test in Node reaches `expo/fetch`),
  and anything sent to a real endpoint (none is chosen). The prototype in `design-system/` still shows a
  four-digit code and needs the matching change in Claude Design (AGENTS.md rule 4). The new strings are
  AI-drafted (`docs/strings-review.md`).

## 2026-09-30 D documentation and consistency for v1.0.0 (#6, #7, #29, #30, #34, #43, #53, #55)

Node v22.22.2; Chromium through playwright-core 1.56.1 for the shots. Nothing ran on a phone, and nothing here
reached git.door43.org (HTTP 403 from this sandbox).

- Red first:
  - #30: SH-1 asserting the platform pair from the `TransferCompleted` events both ways and that the snapshot
    carries no `PlatformPair` failed with the fold in place ("the platform pair is read from the transfer
    events, never folded into a count that leaves in diagnostics"); green once `transfersByPlatformPair` was
    removed from `src/lib/telemetry/folds.ts`. Grepped `src`, `sim`, `scripts` and `app`: no reference left.
  - #29: the `provenance` check with the stories label narrowed to its number failed with
    "en contents.stories[0].title: a label holds only number; content needs provenance"; restored, it passes
    with "18 titles in words, academy and stories exempt as labels".
- #34: nine English values and their fifteen drafts reworded to the glossary; `sync` in the corpus view is
  `catchUp`, the Db transaction parameter `session` is `transaction`, the receiver's peer session is
  `PeerDelivery`; `journal.export()` keeps its name under a new Diagnostics file entry in CONTEXT.md.
- #43: `npm run shots` printed "182 screenshots and the contact sheet in shots/; 173 targets under 44 px
  counting hit slop, 0 text boxes escaping their parent". `npm run shots:publish` wrote the seven contact sheets
  to `docs/shots/` at 760 px wide (814 KB to 1.24 MB each) and `report.json` with repository-relative paths.
- #7: shots.yml ran green in CI on PR #57 (run 36659247711). Observed by the lead from the CI page, not here.
- #55: the live contract ran in the CI verify run 36659247745 of PR #57: 322 production entries over 7 pages, 17
  live releases valid, and `en_obs-tf` v4 the one known gap (HTTP 500). Observed by the lead from the CI log,
  not here; the contract now cites it. Run 36632521030, which PR #1 cited as the green real-data ingest, is
  recorded nowhere in this tracker and is no longer cited. PR #1's commit-message and PR-footer items are moot:
  it was squash-merged as e4a9592 on main.
- #6: architecture.md recounted from the tree (13 kernel modules in `kernelModules`, 11 ports, 42 events in
  `eventSchemas`; the issue said 43, the tree says 42). ADRs 0007 to 0013 written; 14 standing exception rows
  folded into AGENTS.md rule 2, section 7 and PRD DX-4, 12 closed, 5 kept.
- `npm run verify` green: 747 tests in 77 files, 8 checks, 58 scenarios, trace 51 Must (50 by scenario, SE-2 by
  test), 21 fixture burritos, both native bundles free of `sim/`, `scripts/`, sql.js and react-native-web; the
  live contract step skipped offline (HTTP 403).
- Not verified: anything on a phone; the shots workflow and the device workflow on this branch (not pushed); the
  translations of the nine reworded strings (AI-drafted, `docs/strings-review.md`).

## 2026-09-30 M10 merge of U1 and U2 onto N2, and the shots harness through the drafts gate

Node v22.22.2; Chromium through playwright-core for the shots. Nothing ran on a phone.

- Cherry-picked the U1 batch (#35, #36, #38, #39, #40) and the U2 batch (#56, #25, #27, #20, #51) onto the N2
  branch. Conflicts were only in `docs/strings-review.md`, `docs/progress_tracker.md` and `docs/exceptions.md`;
  every side was kept, newest first where the file is newest first.
- Red observed: with both batches in, `npm run shots` rendered `settings--rtl.png` in English in a mirrored
  layout, because the locale gate of #51 defaults to the release gate and the harness boots the root layout.
- Fix: the web-only `src/platform/ports.web.ts` seam hands the root layout `drafts`, the native
  `src/platform/ports.ts` hands it `reviewed`, and `scripts/shots/seed.ts` seeds with the same `drafts`.
- Green observed: `npm run shots` printed "182 screenshots and the contact sheet in shots/; 173 targets under
  44 px counting hit slop, 0 text boxes escaping their parent". `settings--rtl.png` shows the Arabic Settings
  screen right to left, `settings--ur.png` Urdu in Nastaliq and `settings--hi.png` Hindi in Devanagari.
  `npm run verify` is green: 734 tests, 56 scenarios, and both native bundles free of `sim/`.
- Not verified: the native app on a phone still speaking English for an unreviewed phone locale (INFERRED from
  `ports.ts` passing `reviewed`, the same gate as the kernel default, and the bundle check).

## 2026-09-30 U2 share privacy, refused writes, invitation, locale gate (issues #20, #25, #27, #51, #56)

Node v22.22.2. Nothing ran on a phone, and no screen was rendered (`npm run shots` was not run).

- Red first: PA-2 and HO-7 failed on a tap that left the invitation due and on the missing `opensBrowser`
  word (#56, #25). The new `DX-1.a-refused-write-is-a-failure` failed with an unhandled `db.io` rejection from
  `study.save` (#27); the mint ledger test in `sim/kernel-reactions.test.ts` failed with "emitted Failure
  before an event carried the id it minted" with the `compose.ts` change backed out. DX-2 failed on the
  missing `reading` field of the shared file (#20), and the `mintedIds` test for a left-out bookmark failed
  with the `sim/replay.ts` change backed out. `SE-1.unreviewed-locales-are-not-offered` failed with
  `'fr' !== 'en'` and the `locale-signoff` check failed with no sign-off table (#51). The `settleAsync`,
  `leaveOutReading`, `offeredLocales` and `signOffFindings` unit tests were written alongside their code.
- #56: a tap journals `InvitationTapped` then `InvitationDismissed`. #25: both invitation links carry
  `common.opensBrowser` as their hint.
- #27: Bookmarks and Formation write first, emit on success, and on failure emit `Failure` (`db.io`,
  `context.type` the event withheld) and return `{ ok: false, code }`. The memory Db's `failWrites` takes a
  pattern. `useAsyncValue` reports `failure` and keeps the known value. Story screen shows a refused bookmark
  in place.
- #20: the diagnostics file leaves reading out by default; "Include what I read" keeps it. Three event
  fields became optional. A left-out file replays without error and rebuilds all but bookmarks and the last
  passage (`docs/replay.md`).
- #51: only English and signed-off locales are offered (none today); sim devices may pass
  `localeGate: 'drafts'`, which ON-1, HO-2, SE-1 and SH-4 now do.
- One `npm run verify` run failed in vitest with `Failed to load tsconfig 'expo/tsconfig.base.json'` in 16
  files while other worktrees were busy; the file exists, `npm run test` alone passed straight after, and the
  rerun of `npm run verify` was green (INFERRED: a transient read failure under load).
- `npm run verify`: green (669 tests in 64 files, 54 scenarios, 8 checks, trace 0 unproven, contract 21
  fixture burritos, live skipped offline with HTTP 403; bundle android 1913 and iOS 1780 modules).
- Not verified: the Story, Diagnostics, Groups, Session and Home invitation screens in light, dark and
  reduced-blur; the screen reader reading the new hints and the toggle; the new strings in fifteen locales
  (drafted, not reviewed).

## 2026-09-30 U1 script faces, reduce motion, blur nesting, dynamic type and touch targets (#35, #36, #38, #39, #40)

Node v22.22.2; Chromium through playwright-core for the shots. Nothing ran on a phone.

- Red first: `src/shared/theme/script.test.ts` failed to import, then caught `withScript` dropping a semibold
  title to weight 400, then (after the first `ur` and `hi` shots) failed on Nastaliq line height and script
  tracking; SE-1 failed on the missing `onLocale`, then on the missing `setReducedMotion` and settings entry;
  `src/shared/glass/blurLayers.test.ts`, `pressGate.test.ts` (`touchSlop`) and both `touchExtent.test.ts`
  failed before their code; the new large-text shots reported the three tab labels escaping their 52 px pill
  by 2 px on Home, Study and Formation.
- #35: the theme carries the app locale (root layout, through `createSettingsService(kernel).locale()` and
  `onLocale`). `src/shared/theme/script.ts` picks the face from the characters shown: ThemedText, the glass
  button, chip and input, and the Settings, About and Formation Line primitives; Formation blocks go through
  `contentText` keyed on the content language. Study keeps its imports through a re-export. Nastaliq gets a
  line twice the font size and script faces drop letter spacing (exceptions row). Shots in `rtl` (ar), `ur`
  and `hi` show Noto Sans Arabic, Noto Nastaliq Urdu and Noto Sans Devanagari; the Urdu header overlap and the
  spaced Devanagari overlines seen in the first run are gone in the second.
- #36: the root layout reads `AccessibilityInfo.isReduceMotionEnabled` and `reduceMotionChanged`; a
  `settings.reducedMotion` override sits beside Reduce blur. In the harness (Chromium set to
  `prefers-reduced-motion: reduce`) the Settings toggle reads on, so the system value reaches the theme on web.
- #38: `GlassLayer` context; glass inside a `GlassSurface` renders no BlurView. Library shots look the same
  before and after. The BlurView count per screen and frame times were not measured; the reduced-blur default
  is unchanged.
- #39: tab items and the Home Formation tile take `minHeight`; the tab clearance follows the measured bar.
  The harness `large-text` mode zooms text 2x (the Android maximum font scale), a proxy only: React Native Web
  ignores the platform font scale, `maxFontSizeMultiplier` and `adjustsFontSizeToFit`.
- #40: `touchSlop` on Choice, MovementChip, both Toggles, GlassButton and GlassIconButton; the shots audit
  counts the hit slop the controls declare.
- `npm run verify`: green (670 tests in 66 files, 7 checks, 52 scenarios, trace 0 unproven, contract 21 fixture
  burritos, live skipped offline, bundle android 1914 and iOS 1781 modules).
- `npm run shots` before: 101 shots, 0 errors, 0 unnamed, 0 overflow, 383 controls under 44 px by drawn box.
  After: 168 shots (new `ur`, `hi` and `large-text` modes), 0 errors, 0 unnamed, 0 overflow, 0 text boxes
  escaping their parent, 124 targets under 44 px counting hit slop (92 in the original four modes). What is
  left is in Study (the Choices chips and inline word links) and the Formation notes text area.
- Not verified: anything on a phone (ar, ur and hi fonts on iOS and Android, Reduce Motion from the OS
  setting, dynamic type at the platform maximum on both platforms, blur frame time on an Android 12 phone with
  2 GB of RAM).

## 2026-09-30 Integration: catalog and packs onto the corpus batch

Node v22.22.2. Nothing ran on a phone and nothing ran against live DCS (HTTP 403 from the sandbox).

- Cherry-picked the catalog and packs batch (#10, #12, #17, #14, #8, #15, #16, #54) onto the corpus batch
  (#11, #12, #13, #18). Only this tracker conflicted. `npm run fixtures` after both sides left every fixture
  byte-identical, and no scenario count changed.
- `scripts/contract-ingest.ts` now calls `kernel.corpus.attachment('en', books)` directly for GEN RUT PSA MAT JHN
  ROM 3JN, prints each book's rate and fails below 95 percent overall or when a book is not counted.
- Dry-run of the ingest step with `fetch` served from `sim/fixtures/routes.json`: runs end to end; its
  assertions fail as expected on the fixture world and the en_tn line reports no quoted notes. The same
  `attachment` read on the fixture `qaa` pack counts RUT 1 of 2 and 3JN 3 of 3.
- `npm run verify`: green (669 tests in 64 files, 54 scenarios, 7 checks, trace 51 Must and 0 unproven, contract
  21 fixture burritos, live skipped offline).
- Not verified: the live en_tn rate, and how long the seven books take on a CI runner.

## 2026-09-30 Catalog and packs on live data (#10, #12, #17, #14, #8, #15, #16, #54)

Node v22.22.2 in a sandbox with no route to git.door43.org or cdn.door43.org (HTTP 403). Nothing ran on a
phone and nothing ran against live DCS.

- Red first: `LA-2.partial-pack-names-failed-release` failed before the installer change (formation still in the
  defaults); `src/lib/packs/plan.test.ts` failed 4 of 4 before the default pair and publisher order; LA-1 failed
  with `'Fixture A' !== 'Fixture language A'` and `catalog.test.ts` with `normalizeLanguageNames is not a
  function` before the languages list; LA-3 and LA-4 failed with `pack.mixed-packs` with the app-built offer
  disabled; `LA-6.word-links-share-words-payload` failed ("the same article is not extracted a second time")
  before the Words payload was shared.
- Mutations for #54, each run in this worktree and reverted: disabling the language override in
  `corpus/reading.ts` `imageFor` turns LA-3 red; removing the on-disk size check in `install.ts`
  `verifyOnDisk` turns LA-7 red; `textContentType="password"` on the onboarding name field turns ON-4 red.
- `npm run verify`: green (661 tests in 63 files, 54 scenarios, 7 checks, trace 51 Must requirements and 0
  unproven, contract 21 fixture burritos, live skipped offline; bundle android 1917 and iOS 1784 modules).
- `npm run shots -- --only languages,study-audio`: 7 screenshots (light, dark, reduced blur, and right to left for
  Languages), 0 console errors; the "More to download" section renders with each publisher. The "Not yet on this
  phone" section has no shot (the fixture world installs whole packs).
- The live CI step (`scripts/contract-ingest.ts`) was dry-run once against the fixture routes with `fetch`
  replaced, to check it runs end to end; its assertions failed there as expected (21 entries, 3 languages). The
  en_tn attachment assertion reports the corpus `attachment` read as missing until issue #11 lands.
- Not verified: any live install, the real languages list shape (`lc`, `ang`, `ln`, `ld` is taken from issue
  #14), release asset naming beyond `ahr_obs_v1_NN_128kbps.m4a` (Bible chapter asset names are an inference),
  the raw `LICENSE.md` URL at a tag for audio, the size figures in PRD 8.4 after the change (derived, not
  measured), story 1's picture and one chapter of audio on a phone (#8 asks for a recorded phone run).

## 2026-09-30 N2 Transport radio and the Android app package (issues #2 and #3)

Node v22.22.2. Nothing ran on a phone. No Swift or Kotlin was compiled: the sandbox has no Xcode, Android SDK
or Gradle. The two-phone spike (proposal step 4) has not run, so the Transport exception row stays open.

- Red first. `sim/scenarios/SH-1.receiver-proves-the-code.ts` failed with "the sender has an address to type
  or scan" (`offered.address` undefined) before the port change; with the address in place and the sender's
  code check disabled it failed with "a wrong code is declined" (`false`, expected `transfer.declined`).
  `sim/scenarios/SH-2.receiver-opens-the-installer.ts` failed with `installs()` `[]`, expected
  `['transfer/app/unfoldingword.apk']`, while `installApp` did not call the port. The permissions check failed
  with "eas.json profile apk does not set UW_ANDROID_PACKAGE_INSTALLER=1 (SH-2)" against the old `eas.json`.
- Kernel: the receiver's `hello` carries the pairing code; the sender reads it first, declines a missing or
  wrong code with `transfer.declined` (a `Failure`, step `transfer`), closes that link and keeps
  advertising (at most eight refusals). `transfer.connectAt(address, code)`, `transfer.installApp()`. The
  app package is adopted into `transfer/outgoing/app.apk` when it is accepted. Port: `Advertisement.address`,
  `AppPackage.source`, `Transport.install` (proposal `docs/proposals/2026-09-30-transport-port-address-install.md`).
- Platform adapter: `react-native-tcp-socket` 6.4.3 behind `src/platform/transport.ts`, a length-prefixed
  link with pause and resume at 4 MB and 1 MB unread (`src/platform/stream-link.ts`, 4 tests in Node), and
  the local Expo module `modules/uw-radio` (Kotlin `NsdManager`, Swift `NetService`, local IPv4, Android
  `sourceDir` when not split, `ACTION_VIEW` installer). `expo-modules-autolinking resolve` lists `uw-radio`
  for Android (`org.unfoldingword.radio.UwRadioModule`) and Apple (pod `UwRadio`), and
  `react-native-config` lists `react-native-tcp-socket`. Nothing beyond that was checked for the native code.
- Config: iOS `NSLocalNetworkUsageDescription` and `NSBonjourServices: ["_uwapp._tcp"]`;
  `REQUEST_INSTALL_PACKAGES` only when `UW_ANDROID_PACKAGE_INSTALLER=1`, set by the new `apk` profile in
  `eas.json`. `expo config --type introspect` showed the permission only with the flag set.
- Screens: the sender shows its address and a QR code of `unfoldingword://transfer?address=…&code=…` while it
  waits; the receiver can type an address and code, and the link opens Receive with both filled in; a
  received app has an Install the app button. Not rendered on a phone; see the shots line below.
- `npm run verify`: green (658 tests in 62 files, 54 scenarios, 7 checks, trace 0 unproven, contract 21 fixture
  burritos, live skipped offline; bundle android 1923 and iOS 1790 modules).
- `npm run shots -- --only transfer-typed` and `--only transfer`: light, dark, reduced-blur and rtl rendered in
  Chromium, no notes after the Connect button was made large. The sender's waiting screen with the QR code was
  not shot (the harness presses one control per shot).
- Not verified: any of the native code compiling; discovery, the local network prompt, throughput, the
  installer hand-off, or the system camera opening the QR link, on any phone; the socket library under the
  New Architecture (it uses the legacy `NativeModules` bridge; INFERRED to work through the interop layer).
## 2026-09-30 N1 native configuration, backup and release fixes (issues #4, #5, #26, #45, #48)

Node v22.22.2. Nothing ran on a phone. No Swift or Kotlin was compiled (no Xcode, no Android SDK here).

- Red first: the `permissions` check with the `application/x-zip-compressed` alias missing from `app.config.ts`
  (1 finding, #48); `permissions.test.ts` for the iOS bundle identifier before the assertion existed (#45); the
  `permissions` check over the real repo once the library scan and the dangerous list existed and before
  `app.config.ts` blocked them: 31 findings, including `node_modules/expo-network/android/src/main/AndroidManifest.xml
  merges android.permission.ACCESS_WIFI_STATE` (#26); `backup-rules.test.ts` against a stub (2 of 3 failed) and
  the `permissions` check before the plugin set `android:dataExtractionRules` (#5); `src/platform/backup.test.ts`
  before `backup.ts` existed, three boundary tests before `@modules` was a refused device module, and SE-1
  before the privacy screen carried `privacy.backup` (#4).
- `EXPO_OFFLINE=1 npx expo install expo-asset` pinned `~57.0.18` (without `EXPO_OFFLINE` it failed: the proxy
  refuses the Expo API with 403). The `knip` script is now `unused`.
- `npx expo prebuild --platform android --no-install` (template fetched from npm) wrote
  `android:dataExtractionRules="@xml/data_extraction_rules"`, a `res/xml/data_extraction_rules.xml` identical to
  the plugin's copy, 45 `tools:node="remove"` permissions, and the three archive MIME types; the directory
  was then deleted. Gradle's manifest merge was not run (no Android SDK).
- `npx expo-modules-autolinking resolve` finds `backup-exclusion` on apple (`BackupExclusionModule`, pod
  `BackupExclusion`) and android (`expo.modules.backupexclusion.BackupExclusionModule`).
- `npm run verify`: green (670 tests in 65 files, 52 scenarios, 7 checks, trace 0 unproven, contract 21
  fixture burritos, live skipped offline; bundle android 1911 and iOS 1778 modules). The `permissions` summary
  now names what it does not observe: permissions from Maven dependencies outside `node_modules`.
- Not verified: the Swift and Kotlin compile; the iCloud, Manage Storage entry and the flag on a phone (#4);
  the app absent from an Android 12 device-to-device transfer (#5); the merged manifest of a built APK (#26);
  a preview build's `versionCode` increment on EAS (#48); that `com.unfoldingword.iosapp` is the record
  under the unfoldingWord seller in App Store Connect (#45, taken from the issue).
## 2026-09-30 Corpus: note attachment, reading choice, quoted TSV cells, introductions (#11, #12, #13, #18)

Node v22.22.2; Chromium 141 through playwright-core 1.56.1 for the shots. Nothing ran on a phone. Nothing
ran against git.door43.org or cdn.door43.org (HTTP 403 from the sandbox), so no live release was measured.

- Red first, each observed before its change: `src/lib/corpus/alignment.test.ts` "when the target reorders
  the original words" (3 tests, `expected [] to deeply equal ...`); ST-2 `j003` and `j004` on the newly
  aligned 3 John 1:3 attached to `''`; ST-3 read "Ruth spoke in the unfoldingWord t4t." for Simplified;
  `src/lib/corpus/tsv.test.ts` "quoted cells" (3 tests, the spanning note cut at `"First line`,
  `readTsv is not a function`); tsv tests on `3:intro` and `2:front` and ST-2 `opening.intros` undefined.
- #11: a quote attaches by an exact contiguous match in the rebuilt order, otherwise as an occurrence-aware
  multiset in the verse (rarest word fixes the nth occurrence, other words take the instances nearest it).
  New read `Corpus.attachment(language, books?)`; `sim/corpus.test.ts` counts qaa_tn: 5 quoted, 4 attached
  (RUT 1:1 has no alignment). The fixture qaa_ult aligns 3 John 1:3 in English order; `npm run fixtures`
  regenerated qaa_ult, qaa_tn and el-x-koine_ugnt.
- #12: Literal and Simplified are the preferred publisher's ult/glt and ust/gst; ST-3 imports a same-publisher
  t4t, another publisher's ust and the publisher's own ust and ult into qae and asserts the ust is read.
- #18: `readTsv` reads RFC 4180 quoted cells only where needed and returns lines that are not rows;
  `unparsedTsv` (src/lib/burrito/unparsed.ts) feeds `npm run contract` (fixtures fail on any, live notes them).
- #13: `Passage.intros`, book-scoped note link base, intros first in the notes tab. `npm run shots -- --only
  study-chapter,study-passage`: 8 shots; looked at study-chapter in light, dark and reduced blur: both
  introduction cards render above the verse notes and the relative link reads "Ruth 1:16".
- `npm run verify`: green (656 tests in 62 files, 52 scenarios, 7 checks, trace 0 unproven, contract 21
  fixture burritos with live skipped offline, bundle android 1910 and iOS 1777 modules).
- Not verified: the attachment rate on real en_tn, hi_tn or es-419_tn releases (the 95 percent floor is
  agent A's live CI assertion over `Corpus.attachment`); the six hi_tn Acts rows on the real file; that the
  multiset heuristic picks the right instance of a repeated word in real reordered verses (INFERRED from
  the fixture cases only); the intro cards at dynamic type maximum and at 360 px; anything on a phone.
## 2026-09-30 Device CI: Android emulator and iOS simulator workflow

Node v22.22.2 in the sandbox. Nothing ran on a phone, an emulator or a simulator, and nothing has run in
GitHub Actions yet: the sandbox has no `/dev/kvm`, no Xcode, and no route to dl.google.com, github.com
releases or get.maestro.mobile.dev.

- Wrote `.github/workflows/device.yml` (pull_request, workflow_dispatch) with jobs `android` (ubuntu-latest,
  KVM, Java 17, `expo prebuild`, `:app:assembleRelease` for x86_64 signed with the prebuild debug keystore,
  API 30 x86_64 google_apis emulator with 2048 MB RAM) and `ios` (macos-15, newest non-beta Xcode, `expo
  prebuild` with pods, Release simulator build with signing off). Both run the Maestro flows, then the optional
  download flow with `continue-on-error`, and upload `android-maestro`, `android-apk` and `ios-maestro`.
- The Android job prints the APK size and the merged manifest permissions (`aapt2 dump permissions`) to the
  log and the job summary, for the merged-manifest observation issue #26 asks for. Not yet observed.
- Flows in `device/flows/`: `onboarding`, `tabs`, `theme`, `languages`, and `download-language` (tagged
  `optional`), sharing `common/start.yaml`. They target controls by the English accessible names in
  `src/lib/strings/en/`; no `testID` was added and no app code changed.
- Observed here: `npx expo prebuild --platform android --no-install --clean` and `--platform ios
  --no-install` succeed in a scratch copy (Linux, no SDK): package `org.unfoldingword.app`, Gradle 9.3.1,
  release build type signed with `signingConfigs.debug`, Xcode scheme and workspace `unfoldingWord`, iOS
  deployment target 16.4; `ExpoModulesCore` declares Swift 6.0, so Xcode 16 or later. The workflow and every
  flow parse with the `yaml` package; the shell scripts pass `bash -n`; Prettier is clean.
- Not verified: Gradle, xcodebuild, CocoaPods, the emulator, the simulator, Maestro `2.0.3` and every flow
  step. Expect the first CI run to need fixes.

## 2026-09-29 P1 readable names and small visual fixes

Node v22.22.2; Chromium 141 through playwright-core 1.56.1 for the shots. Nothing ran on a phone.

- Red first: `sim/corpus.test.ts` "corpus book names" failed with `device.kernel.corpus.bookName is not a
  function`; HO-3 (card `label`), HO-4 (`next: 'Next: Observation'`), HO-6 (saved `title`), SH-4 (menu `subject`)
  and `sim/study-service.test.ts` "names what a leader reads" failed before the service changes.
- Corpus reads each text book's name from the USFM header (`\toc2`, then `\h`, `\toc1`, `\toc3`) through a
  4 KB `readRange` at ingest and keeps it in `corpus_burritos.book_names` (migration `0102-corpus-book-names`,
  default `{}`). New Corpus functions: `bookName(book, language)` (installed text first, then the English
  domain name), `referenceName(reference, language)` and `title(target, language)`. Packs ingested before the
  migration keep `{}` and show the English name until they are installed again (inference, not tried on a phone).
- Services: Home continue-reading `label`, saved `title` (book name, article title, "Story 2 · title"),
  continue-formation `next`; Study `languageName`, `referenceName`, `label(target)`, passage `label`, audio
  label, `related` with titles, book picker names from the content; Share menu `subject`. No new string keys.
- Screens: Study header shows the language by name like Home; at 360 px the name, the chapter pill and two
  icon buttons do not fit on one row, so the chapter pill moved to its own row under the header, with bare
  chevrons (44 px minimum) as in the prototype. Note support chips, related-article chips, search passage
  rows and full-text passage hits show titles and book names. Formation session keeps the PRD order (FO-2);
  a new `formation-session-end` shot (scrolled to the end) shows the last card clear of the footer.
- `npm run shots` gains `scroll: 'end'` and `type` (fills the first text box); new shots
  `formation-session-end` and `study-search-reference`.
- `npm run verify`: green (648 tests in 61 files, 52 scenarios, 7 checks, trace 0 unproven, contract 21
  fixture burritos, live skipped offline; bundle android 1909 and iOS 1776 modules).
- `npm run shots`: 101 shots, 0 console errors, 0 unnamed controls, 0 horizontal overflow, 383 controls
  visually under 44 px (hit slop not measured on web). Looked at home (light, dark), study passage (light,
  RTL), study audio, study article, search, share, formation session and its end, and the light contact sheet.
- Not verified: anything on a phone; the migration on a device holding an older corpus; long autonyms in the
  Study chip (only "Fixture A" was rendered); dynamic type at the maximum.

## 2026-09-29 M9 merge of the audio player (G2) and the render harness (U2) onto G1

Node v22.22.2; Chromium 141 through playwright-core 1.56.1 for the shots. Nothing ran on a phone.

- `git merge --no-ff g2-player`: conflicts only where both sides appended, all kept: the sixteen locale files
  (I1 and G1 keys, then the four G2 keys), `docs/strings-review.md` (I1 and G1 sections, then G2),
  `docs/exceptions.md` (the player row above the G1 and I1 rows) and this file. `src/lib/kernel.ts` and the
  registry pin in `sim/kernel.test.ts` merged cleanly with `player` after `media`, and the kernel registry
  exception row names player. `npm run verify` green on the merge.
- `git merge --no-ff u2-visual`: conflicts in `package.json` (both `icons` and `shots` scripts),
  `src/features/study/screens/parts/script.ts` (U2's exported `directionOf`), `docs/exceptions.md` (the web
  harness row above the player row) and this file. `app/_layout.tsx` merged without a conflict and keeps
  every behaviour: `createBoot` with `BootFailure` and Try again (T13), `useResume` over `AppState` and
  `useLayoutDirection` (G1), and onboarding and appearance read from the kernel on every render with a
  subscription (U2). `sim/web/ports.ts` gains the memory Picker, since `Ports.picker` is now required (I1).
  Knip, tightened by T13, refused four exports only used in their own file (`nativeForbiddenRoots`,
  `repositoryPath`, `viewport`, `scriptOf`); they are no longer exported. `npm install` left the lock file
  unchanged; `rm -rf node_modules && npm ci` then `npm run verify` green.
- Follow-up: the harness gives the memory Audio port a 3:12 length for every restored `.mp3`, so the audio
  bar can play in the browser, and `npm run shots` gains `study-audio` (Play audio pressed). U2's remaining
  item "Play audio on Study is always disabled" is closed by G2: the shot shows Pause audio, `0:00 / 3:12`,
  the progress bar and both ten-second pills.
- `npm run verify`: green (645 tests in 61 files, 52 scenarios, trace 0 unproven, contract 21 fixture
  burritos, live checks skipped offline; bundle android 1908 and iOS 1775 modules, none from `sim/`,
  `scripts/`, sql.js or react-native-web).
- `npm run shots`: 95 shots, 0 console errors, 0 unnamed controls, 0 horizontal overflow, 376 controls
  visually under 44 px (hit slop is not measured by React Native Web). Looked at home, study passage,
  study audio, formation session, languages (the From a file section with Import from a file and Open),
  settings, transfer and the contact sheets in light, dark and RTL: no regression against the U2 shots; the
  session footer and the Study audio bar sit above the tab bar as before.
- Not verified: anything on a phone (playback through expo-audio, the boot failure screen, resume, the
  direction reload, the file picker); the picker in the harness always cancels, so the import confirmation
  was not shot; story audio in "Play and discuss" (no fixture session carries it); the shots workflow in CI.

## 2026-09-29 U2 Render harness and visual QA in Chromium

Node v22.22.2, Chromium 141 (Playwright build 1194 at `/opt/pw-browsers`) through playwright-core 1.56.1.
Every screen was rendered, in a browser through React Native Web, not on a phone or a simulator.

- `npm run shots` (not part of `npm run verify`): the sim writes five device images from the fixture world
  (`fresh`, `fresh-rtl`, `home`, `reduced-blur`, `rtl`: qaa installed with the image and audio packs, name Grace,
  the Tuesday group started, three saved items, RUT 1:16 last read; reduced blur on; app locale ar), `expo export
  --platform web` builds the app with `src/platform/ports.web.ts` (the memory adapters over sql.js, restored from
  the image), a static server serves both, and Playwright shoots 23 routes and states at 360x800 in light, dark
  (colour scheme emulation), reduced blur and RTL (`dir=rtl`, device locale ar): 92 PNGs plus `shots/index.html`,
  one contact sheet PNG per mode and `shots/report.json` (unnamed controls, controls under 44 px, horizontal
  overflow, console errors). The optional workflow `.github/workflows/shots.yml` uploads them.
- `npm run bundle` now exports with source maps and fails when the Android or iOS bundle holds a module from
  `sim/`, `scripts/`, sql.js or react-native-web. Red with a throwaway `src/platform/ports.native.ts` importing
  `@sim/adapters/ids`: `bundle android: FAIL, the native bundle holds 1 QA harness modules: sim/adapters/ids.ts`
  (same on iOS); green: Android 1895 and iOS 1762 modules, none from those roots.

### Found by looking, and fixed

| Screen | Before | After |
|---|---|---|
| Every deep link (`/study`, `/diagnostics`) | redirected to Home: the root layout's first render after boot read `needed = true` from stale state, so `Stack.Protected` bounced the URL (a launch-time flash of the onboarding guard on a phone is an inference) | the root layout reads onboarding and appearance from the kernel on each render and subscribes for changes |
| Aurora field, story and session wells, protection gradients, refraction | blank on web (`experimental_backgroundImage` is unknown to React Native Web) | `backgroundImage()` in `src/shared/theme` (the web file maps to CSS); native unchanged |
| Home, Continue formation tile | grey night glass | Ocean to Inspire gradient from the prototype (`prototypeValues.sessionTile`) |
| Every GlassInput (onboarding name, language search, settings name) | placeholder, text and search icon blurred by the glass layer (web paint order); the 19 px text field was the only tappable part of a 58 px pill | field and icons above the blur; the field fills the pill height; the browser focus rectangle is off (the pill keeps its focus glow) |
| Study passage | audio bar and the bottom of the helps panel under the tab bar; the chosen verse (RUT 1:16) off screen under the helps panel; helps chips wrapped to two lines at 360 px | `useTabBarClearance()` reserves the tab bar; `scrollToIndex` retries after measuring (three times at most); compact choices scroll sideways on one line |
| Article in RTL | list bullets on the right of left-to-right text | the article body takes the direction of its own script (`directionOf`) |
| Settings | App language row inset 14 px, the cards beside it 18 px | 18 px |
| Chips and choice pills (helps tabs, movement tabs, theme choice) | 30 to 36 px tall with no hit slop | vertical hit slop to 44 px or more |

`npm run shots` after the fixes: 92 shots, 0 console errors, 0 unnamed controls, 0 horizontal overflow. 305
controls are visually under 44 px (most are 30 px `sm` buttons and chips that already carry hit slop); React
Native Web ignores `hitSlop`, so the browser cannot measure what a finger gets on a phone.

### Differs from native (web artefacts, not fixed)

- Blur is CSS `backdrop-filter`, not UIVisualEffectView or the Android blur target; shadows are CSS box shadows.
- `I18nManager.isRTL` does not exist on React Native Web, so directional icons (back and forward chevrons,
  send) do not mirror in the RTL shots; on a phone with an RTL locale they do.
- Fonts load through `FontFace`; dynamic type at the platform maximum has no browser equivalent and was not tried.
- sql.js has no FTS5, so the full-text index cannot be opened in the harness (it is off in every image).
- Fixture pictures are 150-byte grey JPEGs, so wells show grey; real OBS pictures were not rendered.

### Remaining, not fixed (need a service, string or kernel change)

- Home shows book codes: Continue reading and saved passages say `RUT 1:16`, the audio bar `RUT 1 · audio`;
  a saved Words article shows its id segment (`god`). The services return codes and ids; a label needs a service
  change and HO-3 and HO-6 updates.
- Continue formation has no `Next: <movement>` line (`home.formation.next` exists, unused) and a chevron where the
  prototype has play.
- Play audio on Study is always disabled when the audio is on the phone (playback is not wired to the screen).
- The Study chapter pill uses two round icon buttons; the prototype has bare chevrons.
- The session screen puts Key idea above the frame card; the prototype shows the frame first.
- Screens read `Date.now()` for the greeting and the invitation instead of the kernel clock; the harness pins the
  browser clock to 08:20 UTC to match.
- RTL layout on a phone follows the device locale, not the app language: Arabic chosen in Settings on an English
  phone keeps a left-to-right layout (`supportsRTL` in app.config and a reload belong to T13).

### Not verified

- Nothing ran on a phone: native blur, shadows, the Android BlurTarget, fonts, haptics, dynamic type, VoiceOver and
  TalkBack are unverified. The accessibility audit read DOM roles and names, not the native tree.
- The hit slop additions and the input height change were not touched with a finger.
- `.github/workflows/shots.yml` was written, not run.
## 2026-09-29 G2 audio playback: the player kernel module, the audio bar and story audio (ST-4, FO-3)

- Red first: `npm run sim -- ST-4` failed with `services.study.listen is not a function` once the scenario
  installed the audio pack through the study service and drove play, pause and seek; `npm run sim -- FO-3`
  failed with `services.formation.listen is not a function`. The new Audio port contract case ("loads one
  source, plays, pauses, seeks within its length and unloads") failed against the memory adapter while the
  subject provided no playable source. `sim/player.test.ts` "keeps the last clip asked for when two loads
  overlap" failed (the port held the older clip, 40 s instead of 20 s) until port calls were queued in order.
- Built under the exception in `docs/exceptions.md` (rule 4, `src/lib/player`); the audio-player proposal is
  marked built under exception, awaiting approval. `player` is registered in `kernelModules` and the pin in
  `sim/kernel.test.ts`. It journals nothing but a `Failure` with step `audio`; ST-4 asserts that play, pause,
  seek and the end of a clip add no journal entry.
- Screens: the Study audio bar plays and pauses, shows elapsed and total time with a progress bar, and has
  Back 10 seconds and Ahead 10 seconds pills; a failure shows in place in its caption. "Play and discuss" plays
  story audio when a session carries it (the fixtures carry none, so on a phone it still only moves frames).
  Four new string keys in all sixteen locales, listed in `docs/strings-review.md`.
- `npm run verify`: green (638 tests in 59 files, 52 scenarios, 7 checks, trace 0 unproven, contract 21
  fixture burritos, both bundles); live checks skipped offline. The permissions check still passes: no
  FOREGROUND_SERVICE and no iOS background mode.
- Not verified: playback on a phone (expo-audio through `src/platform/audio.ts`, unchanged), streaming from a
  URL (no release carries a stream address, so nothing in the app asks for one), the audio bar and session
  footer in light, dark and reduced-blur, at 360 px, with dynamic type or in RTL. The platform adapter reports
  `ended` only from its `didJustFinish` listener; the player also treats a position at the duration as ended.
## 2026-09-29 G1 buildable gaps from the scope audit (HO-4, HO-6, ST-10, PA-6, PA-2, PRD 9, 11 and 12)

Everything below ran in Node (the sim, Vitest and the checks); nothing ran on a phone.

- HO-6 and ST-10, red first: the extended `HO-6` scenario failed (`+ actual - expected`, `href` undefined on
  every saved item). Home's `saved()` now gives each item an `href`: a passage opens
  `/study?reference=<reference>` (Study already reads `reference` and opens that chapter at that verse), an
  article `/study/article/<id>`, a story `/study/story/<number>`. The scenario reads the reference back out
  of the href and opens it through the Study service. `routes` check: every target served.
- HO-4, red first: the extended `HO-4` scenario failed (the card had no `href`). The Continue formation card
  opens `/formation/session/<track>/<number>` for the active group's next session; with no group it still
  opens the Formation tab.
- PA-6, red first: the rewritten `PA-6` scenario failed (`refreshStories is not a function`). The Home and
  About services gain `refreshStories()`, which both screens call on focus; it reaches the partners kernel
  module's new `refreshIfDue()`, which fetches the feed only when the Http port is online and only once per
  open of the app (it looks back in the journal for an `ImpactStoriesRefreshStarted` since the last
  `AppOpened`), so switching tabs does not refetch or fill the journal. Offline it journals nothing. The
  scenario now goes through Home and About only. `src/features/partners/` (service and strings) had no caller
  outside the sim once Home and About carried the refresh: `grep -rn "features/partners|createPartnersService|
  partnersWords"` over the repository (excluding `node_modules` and agent worktrees) found only
  `sim/services.ts`, so the folder is deleted and PA-2 and ON-4 read the kernel's `partners` module or Home
  instead. The shipped story's copy is unchanged; it still waits on comms (`docs/impact-stories.md`).
- PRD 9 and 12, red first: the extended `SE-1` scenario failed (`phone.kernel.telemetry.leaving is not a
  function`). `leavingFolds` and `leavingCounts` in `src/lib/telemetry/folds.ts` name what may leave the
  device: the PRD 9 list exactly. The telemetry module gains `leaving()`; the privacy screen lists
  `leavingFolds`, so it can no longer drift from what would be sent. `transfersByPlatformPair` stays a fold
  on the phone (PRD 14, SH-1) but is not in either; the decision and a note for Product are in
  `docs/release-checklist.md`. `privacy.counts` now says the app counts these numbers on the phone and will
  send only them, in batches, once sending is turned on in a later release, in English and fifteen locales
  (AI-drafted, `docs/strings-review.md`); `privacy.count.transfersByPlatformPair` is removed everywhere.
- PA-2 on a warm resume, red first: the extended `PA-2` scenario failed (`kept.kernel.resume is not a
  function`). The kernel's controls gain `resume()`: it journals `AppOpened` for today when the last one it
  journaled was for another day, and returns whether it did. The root layout calls it when React Native's
  `AppState` becomes `active` (exception recorded in `docs/exceptions.md`, rule 2 and rule 4, same commit).
  The scenario keeps one phone open for five days with two resumes a day: five days of use, invitation due,
  and its journal replays with no divergence and the same snapshot (DX-3). Because the impact story refresh
  is once per `AppOpened`, a resume on a new day also lets Home fetch the feed again.
- PRD 11 layout direction, red first: the new `needsDirectionChange` case in
  `src/lib/strings/strings.test.ts` failed (`needsDirectionChange is not a function`), then the extended
  `SE-1` scenario (`services.settings.layoutDirection is not a function`). The Settings service gains
  `layoutDirection()`, `onLayoutDirection()` and `directionChangeNeeded(currentIsRTL)`; the root layout, on
  boot and on every app language change, compares with `I18nManager.isRTL`, and on a mismatch calls
  `allowRTL(rtl)` and `forceRTL(rtl)` and `reloadAppAsync` from `expo` (exception recorded). It uses
  `allowRTL(false)` for a left-to-right locale, not `allowRTL(true)`: React Native lays out right to left when
  RTL is allowed and either forced or the phone's language is right to left, so only `allowRTL(false)` keeps an
  English app on an Arabic phone left to right (inference from React Native's `I18nUtil`, not observed on a
  phone). Skipped on web. Settings shows `settings.appLanguage.direction` under the language list, in all 16
  locales (AI-drafted).
- `npm run verify`: green (639 tests, 7 checks, 52 scenarios, trace 51 Must with 0 unproven, contract 21
  fixture burritos with the live check skipped offline, Android and iOS bundles).
- Not verified: any of it on a phone. In particular the direction switch and reload (`I18nManager` and
  `reloadAppAsync` with OTA updates off), that `AppState` reports `active` on each foreground on both
  platforms, the feed fetch against the real `unfoldingword.org` feed (it does not exist yet), each screen in
  light, dark, reduced blur and RTL, and every AI-drafted string. A saved item opens in the current content
  language, not the language it was saved in, when the two differ.

## 2026-09-29 I1 import a burrito file on the phone (SH-3)

Proposal `docs/proposals/2026-09-29-file-import.md`, exception recorded in `docs/exceptions.md` (rule 4) in
the same commit. Everything below ran in Node or in `expo config` and `expo export`; nothing ran on a phone.

- Red first: the extended `SH-3` scenario failed with `languages.importFile is not a function` before the
  service and Packs changes; the new `permissions.test.ts` case lists seven findings for a registration that
  admits `file` URIs, a `public.data` document type, in-place opening and file sharing.
- Picker port (`src/lib/ports.ts`): `pickArchive(): Promise<{ uri } | undefined>`. Platform adapter
  `src/platform/picker.ts` over `expo-document-picker` ~57.0.3 (`application/zip`, `application/octet-stream`,
  copied to the cache); memory adapter `sim/adapters/picker.ts` scripted with a file, a cancel or a failure.
  `compose.ts` passes it to modules unchanged. No port contract case: a real pick needs a person.
- Packs `importPicked()`: a cancel returns `undefined` and journals nothing; a failed pick is a `Failure`
  (step `file`); a file goes through `importFile(uri)`. The Files platform adapter's `adopt` now deletes the
  handed copy when it lies in the cache (the picker's copy) or `Documents/Inbox` (iOS "Open in"), never a
  file the leader owns.
- Languages service `importFile()`, `importOpened(uri)` and `openedName(uri)`; the Languages modal shows a
  "From a file" section with "Import from a file", the failure in place under it, and, when another app
  opened a `.zip` in the app, a card at the top that asks before installing.
- `app.config.ts`: `CFBundleDocumentTypes` for `public.zip-archive` (`LSSupportsOpeningDocumentsInPlace`
  stays false) and a `VIEW` intent filter for `application/zip` and `application/octet-stream` over `content`.
  `app/+native-intent.ts` re-exports `redirectSystemPath`, which sends a `file://` or `content://` URL to
  `/languages?opened=<uri>`. The `permissions` check now also refuses an intent filter scheme other than the
  app scheme and `content`, a document type other than `public.zip-archive`, in-place opening and file
  sharing, and fails if the `.zip` registration disappears on either platform.
- `EXPO_OFFLINE=1 npx expo config --type introspect --json`: MainActivity carries the new filter
  (`android.intent.action.VIEW`, `DEFAULT`, `content` with both MIME types) beside the launcher and the
  `unfoldingword` scheme; Info.plist carries the document type; entitlements `{}`; Android requests
  INTERNET, VIBRATE and MODIFY_AUDIO_SETTINGS with the 14 refused permissions removed, as before.
  `expo-document-picker`'s own Android manifest adds only a `<queries>` entry for `OPEN_DOCUMENT`.
- Six string keys in all 16 locales, drafted by an AI agent (`docs/strings-review.md`); no new failure code.
- `npm run verify`: green (637 tests, 52 scenarios, 7 checks, trace 0 unproven, contract 21 fixture burritos,
  both bundles). An Android `expo export` contains `redirectSystemPath` and the document picker module.
- Not verified: any of it on a phone (the picker, Open in from Files on iOS, a file manager or chat app on
  Android, the Inbox and cache cleanup), the screen in light, dark and reduced blur, RTL, and whether Expo
  Router hands a cold-start `content://` URL to `+native-intent` exactly as the source reads. Android `SEND`
  is not registered (see the proposal). A file opened before onboarding is finished is dropped.

## 2026-09-29 Front matter listed without a scope: CI run 36629971685

Source: GitHub Actions run 36629971685 (real Door43 data) failed two lines, all 18 other live rows passing:
`FAIL live unfoldingWord/en_ult v91: invalid row-ingredients at ingredients/FRT.usfm` and `FAIL ingest: install
of 9 real releases: pack.invalid-burrito`. This sandbox cannot reach git.door43.org (403 through the proxy), so
the real `FRT.usfm` entry was not read here. Inference, from `unfoldingWord/go-rc2sb` `handler/aligned_bible.go`
(identical at v0.5.0 and main `4d7ea61`): a project whose id is not one of the 66 books gets a nil scope, and
`sb.Ingredient.Scope` is `omitempty`, so FRT is listed as `{checksum, mimeType: text/plain, size}` with no
`scope` and is absent from `currentScope`; that matches the captured `currentScope` of 59 books with no FRT.

- Red first: `src/lib/burrito/validate.test.ts` 9 new cases failed (7 unscoped peripheral files, front matter
  alone, an id `QQQ`); `src/lib/burrito/dcs.test.ts` en_ult and `sim/corpus-dcs.test.ts` failed once FRT was
  listed unscoped as go-rc2sb does.
- Fix: the text row accepts a USFM ingredient scoped to one USFM book id (canonical or peripheral: FRT, BAK,
  OTH, INT, CNC, GLO, TDX, NDX, the deuterocanon, XXA to XXG), or unscoped when its file name is a peripheral
  id; it still needs one USFM ingredient scoped to a book of the Bible. Corpus already lists canonical books only.
- Fixture: `qaa_ult` lists FRT.usfm unscoped and drops FRT from `currentScope`; regenerated by `npm run fixtures`.
- `scripts/contract-ingest.ts`: on a failed install it validates each downloaded archive with the pack rows and
  prints the release with the rule, path and message, or the row it validates as.
- `npm run verify`: green (627 tests, 52 scenarios, 6 checks, trace 0 unproven, contract 21 fixture burritos,
  both bundles); live checks skipped offline. Not verified: the real en_ult archive, the ingest smoke, and the
  new failure printing against real data; the next CI run shows them.

## 2026-09-29 F3 real Door43 releases: the shapes read in CI run 36618141715

Source of every fact: GitHub Actions run 36618141715 (job 109576350275), whose `CONTRACT_DESCRIBE` output paged
the whole production `tc-ready` catalog and opened 17 real `sb` archives. This sandbox cannot reach
git.door43.org (HTTP 403 through the proxy), so nothing below touched real data here; everything ran in Node on
fixtures and on test burritos copied from the captured shapes.

- Red first, each observed before the fix:

| Test | Red |
|---|---|
| `src/lib/burrito/dcs.test.ts` (go-rc2sb v0.5.0 shapes) | 9 of 11 failed: en_ult `invalid` (USFM as `text/plain`), en_tw and mr_tW `expected 'wordLinks' to be 'articles'`, en_obs-sq and en_obs-tn `ignored`, en_obs-twl `expected 'wordLinks' to be 'storyHelps'`, provenance with the commit in `tag`, licence not taken from LICENSE.md, formation flavor still `parascriptural/x-obsMovements` |
| `sim/corpus-dcs.test.ts` (Corpus over those shapes) | 3 of 3 failed: `expected [ [ 'NEH', 'RUT' ] ] to deeply equal [ [ 'RUT' ] ]` (stub book listed), `expected undefined to be 'God'` (payload/ article ids), story helps missing |
| `src/lib/corpus/readings.test.ts` (catalog Bible codes) | 4 failed: ar_arst, ar_nav, en_t4t read as literal; "Texto Puente Simple" read as literal |
| `sim/packs.test.ts` peer swap, after offers began carrying the release | `expected { ok: true ... } to match object { ok: false }`; fixed by carrying the commit in the offer |
| `DX-3` after file imports lost their tag | the replayed file install became `http.status` for `sb/unrecorded.zip`; fixed by recovering the release from the catalog by commit |

- Mismatches fixed: M1 (USFM `text/plain`, told by `.usfm`), M2 (Words are `x-bcvarticles` from a `tw`
  repository), M3 (`payload/kt/god.md` is `tw/bible/kt/god`), M4 (relative `./payload/...` TWLinks), M5 to M7
  (`x-obsnotes`, `x-obsquestions`, `obs-twl` scoped `{OBS: []}`), M8 to M10 (revision is the commit; tag and
  `released` come from the catalog, the peer offer, or the catalog release matching a file's commit; the
  generation timestamp is no longer a release date), M11 (statement `mimetype` and `lang` optional; the shown
  licence adds CC BY-SA 4.0 from LICENSE.md when the statement names none), M15 (tests pinning the captured USFM
  heads), M16 (formation row renamed to the catalog flavor, still provisional), M17 (audio recorded as release
  assets, an open question in the proposal, nothing built), M18 (codes pinned), M21 (contract rewritten), M22
  (fixture `hbo_uhb` retagged v3.0.0 and `en_obs-tf` v4 to match the catalog; the old v2.1.30 and v1 archives are
  deleted because their tags left the fixture catalog).
- Not fixed: M12 (the two unseen extra OBS content files; no story body was captured), M13 (TA matched the
  existing row only by reading; now in the live samples), M19 (the 16 `ts` OBS repositories, unsampled), M20
  (the non-TSV `peripheral/x-OBSTranslationQuestions`, still ignored), and the `sourceUrlOf` link for a file whose
  tag is `unrecorded`, which points at `releases/tag/unrecorded`; changing it is a change to `src/lib/domain/`
  and needs a proposal.
- USFM (M15): the parser already read every captured head (chunk markers, braces around implied words, nested
  `\zaln-s`, unprefixed `lemma` and `strong`, `c:H3315`, word joiners, `\cl`, `\mt2`, front matter, a stub book);
  the new tests passed on their first run and pin that. The stub book is dropped at ingest: a USFM ingredient of
  64 KB or less with no `\v` is not listed as a book (a bounded read, so the streaming install test still holds).
- Literal and simplified (M18): pinned from codes, labelled inference because the capture has no titles for
  these: `avd` (Van Dyck) and `bsb` (Berean Standard) literal; `nav` (New Arabic Version), `arst` (by the `st`
  suffix, as in `gst` and `ust`) and `t4t` (Translation for Translators) simplified; `tpl` literal from the
  es-419 burrito's own abbreviation, observed.
- A title note at `1:0` in obs-tn is kept as frame 0 (the story title).
- Fixtures rebuilt with `npm run fixtures` (21 burritos, 208 KB): go-rc2sb metadata, `text/plain` USFM with
  `FRT.usfm` and a stub `NEH.usfm`, original-language `\w` with `lemma` and `strong`, Words and Word Links with a
  `payload/` tree and relative links, story helps as `OBS.tsv` (new `qaa_obs-twl` with `rc://` links), bare
  statements on stories, catalog entries with every observed key, pages served with `x-total-count` and `Link`.
  Scenario counts moved from 11 to 12 resources in `qaa` and 20 to 21 releases for the new fixture.
- Live check (`npm run contract`): now pages the whole catalog, samples one release per row and form (en_ult,
  en_ust, hbo_uhb, ugnt, es-419 glt and gst with their readings, en_tn, en_twl, en_tq, en_tw, en_ta, en_obs,
  sw_obs, en_obs-tn, -sq, -tq, -twl; en_obs-tf reported as a gap), and in CI installs nine real English releases
  through the kernel on memory adapters and reads TIT 1:1, story 1 and `tw/bible/kt/god`. `CONTRACT_DESCRIBE=1`
  no longer prints the 322 catalog items; `full` does. Offline here it printed
  `live: skipped, offline (HTTP 403 ...)`.
- Not verified: anything against real data (the next CI run is the check); the ingest smoke end to end, which
  cannot run here; that a catalog `commit_sha` always equals the burrito's `revision` (inference: both come from
  the tag's commit; catalog installs do not depend on it, peer and file imports do).
## 2026-09-29 T13 Release wiring

Node v22.22.2, Expo SDK 57, offline (`EXPO_OFFLINE=1`). Nothing ran on a phone, a simulator or a browser, and
no EAS build or GitHub release ran.

- `app.config.ts` (loaded by Expo's own loader with `"type": "module"`; `npx expo config --type public`,
  `--type prebuild` and `--type introspect` all exit 0 offline). `CI=1 npx expo prebuild --no-install --clean`
  finished, and the generated projects were read, then deleted: `AndroidManifest.xml` requests only
  `INTERNET`, `VIBRATE` and `MODIFY_AUDIO_SETTINGS`, marks the 14 refused permissions `tools:node="remove"`
  and sets `android:allowBackup="false"`; `Info.plist` has no usage description, no background mode and
  `NSAllowsArbitraryLoads` false; `PrivacyInfo.xcprivacy` carries the config's four API reasons, no tracking
  and no collected data. The debug-only manifest React Native adds still requests `SYSTEM_ALERT_WINDOW` for
  the developer menu; release builds do not (inference from Android's manifest merge priorities, not built).
- Icons: `npm run icons` (`scripts/icons/`, a PNG reader and writer over `node:zlib`, no new dependency)
  draws `assets/icon.png`, the adaptive foreground and monochrome layers and the splash mark from
  `design-system/assets/logo/logo-mark-color.png` and `design-system/tokens/colors.css`. Viewed as images;
  not seen on a launcher.
- New check `permissions` (`scripts/checks/permissions.check.ts`, logic in `permissions.ts`, tests in
  `permissions.test.ts`). New dependencies `expo-splash-screen` and `expo-system-ui`, in
  `docs/dependencies.md`.
- `eas.json` (development, preview APK, production bundle; a submit profile with no credentials) and
  `.github/workflows/release.yml` (tag `v*`: verify, EAS preview build, APK attached to the release). Neither
  has run: there is no Expo account token here.
- Boot: `createBoot` (`src/shared/kernel/boot.ts`) and `BootFailure` (`src/shared/ui`); the root layout keeps
  the launch screen until the kernel starts or fails. `failure.boot` in all 16 locales. Exception recorded.
- knip: `ignoreExportsUsedInFile` now covers types and interfaces only; 61 value exports used only in their
  own file were unexported (each grepped across `src`, `sim`, `scripts`, `app`, `migrations` and `tests`; the
  only other matches were separate definitions with the same name), and `pluralCategories` became a type.
- AGENTS.md rule 1: "New string" now names `src/lib/strings/en/` and `src/lib/strings/locales/` instead of
  the missing `src/lib/strings.ts`. A doc-only correction, `docs/proposals/2026-09-29-agents-strings-path.md`.
- Proposal `docs/proposals/2026-09-29-backup-exclusion.md`: expo-file-system 57 and expo-sqlite 57 have no
  way to exclude a path from iCloud backup (grepped for `isExcludedFromBackup`: nothing), and both keep their
  data under `Documents`.
- `docs/release-checklist.md` maps PRD section 13 to evidence; README gains status, cockpit, device and
  release sections.

### Observed red, then green

| Test | Red | Green |
|---|---|---|
| `npm run checks` with the first `app.config.ts` | `FAIL permissions`: `Info.plist allows arbitrary loads` (the Expo template's default) | `NSAllowsArbitraryLoads: false`, `NSAllowsLocalNetworking: true` for Metro in debug |
| Same, with plain `'expo-audio'` and no `allowBackup` or `blockedPermissions` (throwaway) | 22 findings, among them `requests android.permission.RECORD_AUDIO`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `READ_EXTERNAL_STORAGE`, `SYSTEM_ALERT_WINDOW`, `allowBackup is not "false"`, `Info.plist carries NSMicrophoneUsageDescription`, `background modes audio` | `pass permissions: Android requests INTERNET, VIBRATE, MODIFY_AUDIO_SETTINGS; 14 refused permissions blocked; allowBackup false; no iOS usage description, background mode or entitlement` |
| `boot.test.ts` with the rejection handler removed (throwaway) | 3 failed: `promise rejected "Error: db.io" instead of resolving` | 4 passed |

`npm run verify` exit 0: see the tail in the T13 report; `Test Files 56 passed`, `Tests 597 passed`, `7 checks, 0 pending, none failed`,
`sim: 52 scenarios, 52 passed`, `trace: 51 Must requirements, 50 with a scenario, 1 proven by a test`,
`bundle android: pass`, `bundle ios: pass`.

### Not verified

- No EAS build, no store upload, no GitHub release, no workflow run.
- The failure screen and the launch screen were never rendered; a real `kernel.start()` rejection on a phone
  was never provoked.
- The icons on an iOS home screen and an Android launcher (masks, monochrome themed icons), and the splash in
  dark mode.
- That `CFBundleLocalizations` with `ExpoLocalization_supportsRTL` flips the layout on iOS for ar, ur and fa.
- The privacy manifest reasons against what the bundled pods actually call; App Store Connect's check will say.

## 2026-09-29 U1 Transfer, Share and diagnostics screens, and pictures from the device

Node v22.22.2. Everything below ran in Node through ESLint, TypeScript, Vitest, the checks, the sim and the
Metro bundle for Android and iOS. No screen was rendered: nothing ran on a phone, a simulator or a browser.

- Routes: `/transfer` (modal), `/share` (modal) and `/diagnostics`, each a one-line re-export of
  `src/features/{transfer,share,diagnostics}/screens/*Screen.tsx`, registered in the root `Stack`. Formation's
  story session gains a Share action that opens `/share?kind=story&number=<n>`.
- Transfer screen: send or receive; on send, the language's resources with sizes (all chosen at first), the
  app package on Android with its size or the iPhone reason, the selection summary, the pairing code and
  progress, then sent or failed in place with Try again. On receive: looking for nearby phones, peers with
  their codes, the offer with a subset choice, progress, ready to read with Open (sets the content language
  and goes to Study), and the app package's ready-to-install state. When `capabilities().available` is
  false, which is what a phone shows today (`src/platform/transport.ts` stops at the seam), the screen shows
  `failure.transfer.unavailable` and the transfer note and nothing else.
- Share screen: share as text, share as audio when the passage has audio (otherwise the no-audio line), the
  attribution note (SH-5), a failure in place under the control that failed, and a dismissed share leaves
  the sheet open. Diagnostics: one sentence of what the file holds and the share action.
- Media addresses: `Files.uriOf(path)` on the port, both adapters and a port contract case; a `media`
  kernel module answers only under `packs/` and `partners/images/`. Services expose `study.picture(frame)`,
  `formation.picture(frame)`, `ImpactStoryView.image` and the Home invitation `image`; the Formation frame
  card, the Study story reader, the About and impact story wells and the Home invitation render the picture
  under the protection gradient, and keep the Ocean well when there is none. Proposal
  `docs/proposals/2026-09-29-media-addresses.md`, exception recorded.
- New check `routes` (`scripts/checks/routes.check.ts`, logic in `routes.ts`, tests in `routes.test.ts`).
- New strings `study.frame.picture` and `transfer.app.ready` in all 16 locales, listed in
  `docs/strings-review.md`.

### Observed red, then green

| Test | Red | Green |
|---|---|---|
| `npm run checks` with the routes check, before the three routes | `FAIL routes`: `LanguagesScreen.tsx navigates to /transfer`, `SettingsScreen.tsx navigates to /diagnostics`, `study/screens/parts/routes.ts navigates to /share`, each `which no route file under app/ serves` | `pass routes: 19 routes, each a re-export of a feature screen; 34 navigation targets, each served` |
| Same, with a throwaway `app/throwaway.tsx` re-exporting `@features/ghost/screens/GhostScreen` | `app/throwaway.tsx re-exports src/features/ghost/screens/GhostScreen.tsx, which has no default export` | throwaway removed |
| Port contract with the memory `uriOf` answering for any path (throwaway) | `a directory has no address: expected undefined, got "memory://device/contract/3/pictures"` | 18 passed |
| PA-6 and `sim/media.test.ts` with `media.uriOf` answering nothing (throwaway) | `FAIL PA-6.impact-stories`; `Tests 1 failed / 1 passed` | pass |

`npm run verify` exit 0: `Test Files 54 passed`, `Tests 590 passed`; typecheck pass on the three projects;
`6 checks, 0 pending, none failed` (strings: 425 keys in 16 locales); `sim: 52 scenarios, 52 passed, 0 failed`;
`trace: 51 Must requirements, 50 with a scenario, 1 proven by a test on the documented list, 0 unproven`;
`contract: 20 fixture burritos, 0 failed` (live skipped offline); `bundle android: pass` (1905 modules),
`bundle ios: pass` (1771 modules).

### Not verified

- No screen was rendered: light, dark, reduced blur, 360 px width, dynamic type at the maximum, RTL and
  screen reader labels are unverified beyond the code.
- The transfer flows beyond the unavailable state never ran on a phone: no radio exists. They are wired to
  the service calls the sim proves (SH-1, SH-2), but the screen itself was not driven.
- `File(...).uri` from expo-file-system rendering in `Image` on iOS and Android, and the picture crop.
- Pushing `/transfer` as a modal over the Languages modal, and `router.navigate('/study')` from it
  returning to the tabs, are inferences about Expo Router's native stack.
- Installing a received app package: the screen shows the ready-to-install state and stops there.
- The two new translations by a native speaker.

## 2026-09-29 M8 merge of the F2 fixes onto T8, T7b, M7 and the screens (T10 to T12)

Node v22.22.2. Everything below ran in Node through Vitest, the sim, the checks and the Metro bundle;
nothing ran on a phone and no screen was rendered.

- `git merge --no-ff f2-fixes` (F2 based on `de96dd2`) conflicted only in this file: both sides kept,
  main's entries above F2's.
- Red after the merge, fixed in the merge commit: typecheck, `src/lib/catalog/resourceTypes.ts` imported
  `resourceCode` and `simplifiedTextCodes` from `corpus/layout`, which F2 moved; it now asks
  `readingOfText` in `src/lib/corpus/readings.ts`, so the catalog and Corpus name a text reading the same
  way. `src/lib/share/payload.test.ts` lacked the new `PassageText.titles`. SH-3 failed on
  `packs/language/qab/id-000002/` against `id-000001/`: its last assertion compared whole paths, which now
  hold an install id; SH-3 now compares the files under each burrito's `root`.
- Transfer: the receiving peer session answers `{ ok: true, path }` with the staging file under
  `transfer/incoming/` instead of the archive's bytes. New test in `sim/transfer.test.ts`, observed red on
  the old receiver: `AssertionError: expected false to be true`.
- Settings: `fullText()` reads `corpus.indexWanted` (on when every installed language wants the index),
  and `setFullText(false)` calls `corpus.dropIndex`. The `settings.fullText` preference key is removed
  from `src/lib/domain/preferences.ts` so the wish has one writer (Corpus); CONTEXT.md's Preference entry
  says so. SE-1 extended (the wish survives a restart, off drops the index with `IndexDropped`), observed
  red first: `turning it off drops the index and gives the space back`, `true !== false`.
- The Hermes plural rules polyfill (`src/platform/intl.ts`, its import in `app/_layout.tsx`,
  `tests/intl-polyfill.test.ts` and the three `@formatjs` packages) is removed. Grepped `app`, `src`,
  `sim`, `scripts` and `tests` for `PluralRules` and `@platform/intl`: only `scripts/checks/plural.test.ts`
  uses `Intl.PluralRules`, in Node, as the reference. `docs/dependencies.md` records the removal.
- Study: a chapter's title (`PassageText.titles`) shows above its first verse in `VerseList`.
- `npm install`, then `rm -rf node_modules && npm ci`, then `npm run verify` green: 52 test files, 583
  tests; 5 checks pass (owns: 13 owners, 27 tables; strings: 423 keys in 16 locales); sim 52 of 52; trace
  51 Must requirements, 50 with a scenario, 1 (SE-2) by a test on the documented list, 0 unproven,
  enforced; contract 20 fixture burritos, live skipped offline; bundle android and ios pass.
- Not verified: the chapter title row rendered anywhere; `Intl.NumberFormat` and `Intl.DateTimeFormat` on
  Hermes without the removed polyfills (inference: Hermes ships both, and the removed `intl-locale` was
  only for the plural rules matcher); a transfer received into a real file system. The `study` flag on
  notes and questions is not shown on the Study screen: telling a study note from a translation note would
  need a new string in 16 locales, left for the polish task. A journal recorded before this merge that
  holds `PreferenceChanged` for `settings.fullText` no longer validates (inference; no such journal has
  left a device).

## 2026-09-29 M7b Transfer, Share and diagnostics services, DX-4 and trace enforced

Node v22.22.2. Everything below ran in Node through Vitest, the sim and the checks; nothing ran on a phone,
no radio was used, and no screen exists for these services yet.

- Added `src/features/transfer`, `src/features/share` and `src/features/diagnostics` on the T8 pattern
  (`createXService(kernel)`, words from the feature's `strings.ts`). The receiving side of Transfer is one
  `kernel.packs.install(fromPeer(session))` inside `accept`. Share reads the passage or story through Corpus in
  the content language and hands it to `kernel.share` with the app language. Diagnostics shares
  `kernel.journal.export()` and `kernel.snapshot()` through `kernel.share.journal`. Settings gains a
  `diagnostics` entry.
- New strings `transfer.code`, `transfer.code.hint`, `transfer.nothing`, drafted in all 16 locales and listed
  in `docs/strings-review.md`.
- Feature-service coverage added to SH-1, SH-2, SH-4 and DX-2 (sim helper `transferThroughServices` in
  `sim/transfer.ts`). Observed red with throwaway edits, each reverted:

| Throwaway edit | Red |
|---|---|
| Transfer service installs from a peer session that offers nothing | `FAIL SH-1 ... the result is ready to read` |
| Share service passes `locale: 'en'` for a passage | `FAIL SH-4 ... the app language is used` |
| Diagnostics view body reads `settings.diagnostics.about` | `FAIL DX-2 ... Expected values to be strictly deep-equal` |
| `sim/scenarios/SH-5...ts` moved out of the directory | `npm run trace`: `FAIL no scenario (DX-4): SH-5`, exit 1; `FAIL DX-4 ... every Must requirement has a scenario` |

- The trace functions moved from `scripts/trace/trace.ts` to `sim/trace.ts` (with `traceRepository`) so the
  DX-4 scenario can run them; the sim may not import `scripts/`. `npm run trace` now passes `--enforce`.
  SE-2 is accepted on its type-level test through `testProvenRequirements`, recorded in `docs/exceptions.md`.
- `npm run verify` green: 48 test files, 482 tests; 5 checks pass (strings: 417 keys in 16 locales); sim 52 of
  52; trace: 51 Must requirements, 50 with a scenario, 1 (SE-2) proven by a test on the documented list,
  0 unproven, enforced; contract 20 fixture burritos, live skipped offline; bundle android and ios pass.
- Not verified: any screen over these services; a real radio; installing a received app package on
  Android (the service reports the file ready to install and stops there); dynamic type and contrast for
  SE-2; the new translations by a native speaker. `sizeIn` is now copied in four feature `strings.ts` files
  because features may not import each other and `src/shared/` needs a proposal.

## 2026-09-29 M7 merge of Transfer and Share (T7b) onto Formation, the platform adapters and T8

Node v22.22.2. Everything below ran in Node through Vitest, the sim and the checks; nothing ran on a phone
and no screen was rendered.

- `git merge --no-ff t7b-transfer` conflicted in this file (both entries kept, T7b above T8),
  `docs/exceptions.md` (the kernel row lists every module; all eight slots are filled and nothing is pending),
  `docs/strings-review.md` (both notes kept), `sim/kernel.test.ts` and `src/lib/kernel.ts` (every module:
  preferences, bookmarks and partners from T8, then transfer and share), and `src/lib/domain/events.ts`
  (main's `GroupActivated`, `PositionChanged` and `LessonCompleted` rows kept; T7b's wider Transfer rows
  replace the narrow ones; replay classes unchanged: every Transfer row stays `verbatim`).
- Auto-merged and read: `sim/replay.ts` (T7b's `mintedIds` counts only ids that a `redo` or `follows` event
  carries; T8 did not change it), `src/lib/telemetry/folds.ts` (T7b's `transfersByPlatformPair`).
- Red after the merge: typecheck, `src/features/settings/service.ts(239,68): error TS2554`, because the new
  fold had no `privacy.count.transfersByPlatformPair` string. The key is drafted in all 16 locales and listed
  in `docs/strings-review.md`; the privacy screen lists the new fold, and SE-1 now compares the privacy counts
  with `Object.keys(emptyTelemetry)` so a fold added later cannot leave the device unlisted.
- `npm run verify` green: 48 test files, 480 tests; 5 checks pass (strings: 414 keys in 16 locales); sim 51
  of 51; trace reports SE-2 and DX-4 without a scenario (reporting only); contract 20 fixture burritos, live
  skipped offline; bundle android and ios pass.
- Not verified: the new translation by a native speaker. PRD section 9's analytics row names the seven
  counts; the per-platform-pair count comes from its success-metrics table, and the analytics row should
  name it too (a product edit, not made here).

## 2026-09-29 T7b Transfer and Share

Node v22.22.2. Everything below ran in Node through Vitest, the sim and the checks; nothing ran on a phone,
no radio was used, and no screen was rendered.
## 2026-09-29 T12 Formation, About, Licence, Privacy and Settings screens

Node v22.22.2. The screens were typechecked, linted, scanned by the strings check and bundled for Android
and iOS through Metro; none was rendered, on a phone or through react-native-web.
## 2026-09-29 T10 Onboarding, Home, Languages and the shared screen pieces

Node v22.22.2. Everything below ran in Node through ESLint, TypeScript, Vitest, the checks, the sim and the
Metro bundle for Android and iOS. No screen was rendered: nothing ran on a phone, a simulator or a browser.
## 2026-09-29 T11 Study screens

Node v22.22.2. Everything below ran in Node through Vitest, the checks, the sim and the Metro bundle; no
screen was rendered, on a phone or in a browser.

### Observed red, then green

| Test | Red | Green |
|---|---|---|
| SH-1, SH-2, SH-3 (transfer part), SH-4, SH-5, DX-2, DX-3 (transfer and share part), written before the modules were in `kernelModules` | `sim: 25 scenarios, 18 passed, 7 failed`: `Cannot read properties of undefined (reading 'offer')`, `(reading 'capabilities')`, `(reading 'passage')` | pass |
| SH-1 against the first draft | `the omitted simplified text did not travel`: `availableTexts` is `[]` when one reading exists (ST-3), not `['literal']`; then `nothing of the transfer is left`, which counted the empty `transfer/` directory | assertions corrected; pass |
| `moves a pack in many small chunks` in `sim/transfer.test.ts`, 600-byte link | timed out: the offer frame was larger than the link allows, the send failed, and the sender waited to drain a link it had not closed | messages over the limit travel as `part` frames; a failed side closes before it drains; pass |
| DX-3 with `mintedIds` counting ids from `verbatim` events again (throwaway edit) | `a transfer and a share replay event for event`: divergence at index 5, the redone install took the transfer's id | pass after revert |
| `refuses an archive whose digest does not match` with the md5 comparison removed from `src/lib/transfer/receiver.ts` (throwaway edit) | `1 failed` | pass after revert |

`npm run verify` exit 0: `Test Files 39 passed`, `Tests 422 passed`; `owns: 9 owners, 16 tables, 10 created
by migrations, one writer each`; `strings: 407 keys in 16 locales`, each complete; `5 checks, 0 pending, none
failed`; `sim: 25 scenarios, 25 passed, 0 failed`; `trace: 51 Must requirements, 25 with a scenario, 1 with a
test only, 25 unproven`; `contract: 20 fixture burritos, 0 failed` (live skipped, offline); `bundle: skipped`.

### What later tasks must follow

- The receiving half is two calls: `transfer.accept(selection)` returns a peer session once every archive is
  in `transfer/incoming/` and its md5 matches, then `packs.install(fromPeer(session))`. The feature service
  makes both calls; Transfer cleans `transfer/incoming/` when it observes that install end.
- `transfersCompleted` now counts the receiving side only, so a transfer is counted once across two phones,
  and `transfersByPlatformPair` splits the same count by `ios`/`android` pair (PRD 14). The privacy screen
  copy (`privacy.count.transfersCompleted`) does not mention the split; product should confirm it.
- The share link is one constant, `getTheAppLink = 'https://unfoldingword.org'` in
  `src/lib/share/payload.ts`, until the short link domain is chosen (PRD 15, open).
- The sim world's bus carries at most 4 KiB per chunk (`worldChunkBytes`), so every scenario transfer is
  chunked; `createWorld({ maxChunkBytes })` sets another size.
- The sim's Android devices report `app/unfoldingword.apk` (96 KiB) as the app package; a scenario writes the
  bytes there before offering it.

### Not verified

- No radio: the Transport platform adapter is still the open proposal, so throughput, message framing on a
  real stream, back pressure and link timeouts are unproven. `TransportLink.receive` has no timeout; a peer
  that stalls without closing holds a transfer until the leader cancels.
- The Android app package is saved to `transfer/app/unfoldingword.apk` with state `ready-to-install`;
  handing it to the package installer is an OS intent outside the kernel, not written or tried.
- A replay of a journal that received the app package shows no `receivedApp`, since the file is not in the
  journal (named in `docs/replay.md`).
- The archive the sender writes is proven to validate against the fixture rows only; no real go-rc2sb
  release was re-zipped, since git.door43.org is blocked here.
- `docs/content-contract.md` says the app writes a burrito for a share of a passage; Share sends text and
  audio files, not burritos (SH-4). The sentence needs a product decision, not a code change.
| `npm run checks` with the first screens | `FAIL strings ... SessionScreen.tsx has the literal "common.busy"` and every other key passed to `words.t`: the prose scan read string keys as copy | `pass strings ... 102 screen and shared files hold no literal copy` after `isStringKey` in `scripts/checks/strings-literals.ts` (test: `reads the key handed to words.t or words.plural as a key, not as copy`) |
| `npm run checks` with `setEnglishFailure('http.offline')` in a screen | `FAIL strings ... has the literal "http.offline"` | the offline code comes from the service's `download` outcome instead; FO-5 asserts it |

### Decisions

- Screens reach only their own feature's `service.ts`. Formation gains `languageName` and `download(pack)`
  (the one-tap English pack, FO-5); About gains `story(slug)` and `openStory(slug)` (PA-6, counts
  `ImpactStoryOpened`). Asserted in FO-5 and PA-6.
- External links (Give, the three About links, the full impact story) open through `router.push(url)`,
  which Expo Router hands to the system browser.
- Story pictures and impact-story images render as a calm Ocean well: `Frame.image.path` and the cached
  impact image are paths under the Files port root, and no port or kernel fact turns a path into a
  renderable URI. A remote image URL is not loaded, since that would be a network call outside the Http port.
- The Settings diagnostics row navigates to `/diagnostics`, which no route serves on this branch.

`npm run verify` exit 0: `Test Files 45 passed`, `Tests 460 passed`; `5 checks, 0 pending, none failed`;
`sim: 46 scenarios, 46 passed, 0 failed`; `contract: 20 fixture burritos, 0 failed`; `bundle android: pass`,
`bundle ios: pass`.

### Not verified

- No screen was rendered: light, dark, reduced blur, 360 px width, dynamic type at the maximum, RTL and
  screen reader labels are unverified beyond the code.
- Frame play steps every 6 s (`frameDwellMs`, from the prototype); story audio is never available.
| `npm run checks` once the first screens called `words.t('common.back')` | `FAIL strings`, 80 findings such as `ChooseLanguage.tsx:27 has the literal "common.back"` (the prose rule reads a dotted key as prose) | the scan takes the English keys and failure codes as names, not copy: `pass strings ... 98 screen and shared files hold no literal copy` |
| `reads a string key or a failure code as a name, not as copy` in `scripts/checks/strings.test.ts` | my own expected list missed `common.close`: `expected [ 'common.back', 'http.offline', ...(2) ]` | 8 passed |
| `npx tsc` with `ThemedText` taking a `role` prop | `TS2322: Type 'string' is not assignable to type 'undefined'` (React Native's `Text` already has `role`) | the prop is `variant` |
| `npx tsc` with the Languages header calling `words.t('transfer.open')` | `TS2554: Expected 2 arguments, but got 1` (the languages words did not cover the `transfer` area) | `LanguagesWords` covers `transfer` |
| `knip` with the `sharedPrimitivesAwaitingScreens` entries removed | 20 unused exports and 51 unused types in the four shared barrels | the shared barrels are entries as the public surface of `src/shared/*` |

### Decisions

- **Routes.** `app/_layout.tsx` renders an Expo Router `Stack` with `Stack.Protected`: `onboarding` while
  `onboarding.needed()`, otherwise `(tabs)` and `languages` (a modal). The root re-reads `needed()` on every
  preference change through `home.onChange`, so choosing a language (or English) lands on Home. `app/(tabs)`
  holds the Home route; Study and Formation are registered as tab names only (T11 and T12 add
  `app/(tabs)/study.tsx` and `app/(tabs)/formation.tsx`). The bundle passes without them.
- **Tab bar.** `app/(tabs)/_layout.tsx` re-exports `src/features/home/screens/TabsLayout.tsx`, since Home's
  words own the `nav.*` labels and a nested layout may reach a feature only through its screens.
- **Shared pieces** in `src/shared/ui`: `ScreenScaffold`, `Header`, `IconAction`, `SectionTitle`, `Row`,
  `Card`, `Tappable`, `ProgressBar`, `EmptyState`, `Notice`, `Badge`, `Dot`, `Sheet`, `Logo`, `TabBar`,
  `ThemedText`, `useAsyncValue`, `useChanges`, and the prototype literals in `prototypeValues`
  (exception recorded).
- **Logo.** The two horizontal lockups are imported from `design-system/assets/logo/` through a scoped alias,
  as the fonts are, rather than copied (exception recorded).
- **Strings check.** A literal that is exactly an English string key or a failure code is a name, not copy.
- **Home checks the catalog** on first render (`home.checkForUpdates()`, HO-8) so what is new appears without
  opening Languages. HO-8 now asserts it through the Home service; the method was written before the
  assertion, so this part was not observed red.
- **Progress** on Home and in Languages is read again every second while a pack installs, since no service
  offers a change signal for install progress. Inference: a `packs` progress listener on the service would
  replace the polling.
- **No new strings, no new dependencies.**
- **Web rendering harness: not built.** `react-native-web` would need a third adapter set for Files and Db
  (the platform adapters use expo-file-system and expo-sqlite, which have no usable web implementation here,
  and the memory adapters live in `sim/`, which app code may not import). Rule: every port has exactly two
  adapters. Left for a decision.

`npm run verify` exit 0: `Test Files 45 passed`, `Tests 465 passed`; typecheck pass on the three projects;
`5 checks, 0 pending, none failed`; `sim: 46 scenarios, 46 passed, 0 failed`; `trace: 51 Must requirements,
44 with a scenario, 1 with a test only, 6 unproven`; `contract: 20 fixture burritos, 0 failed`;
`bundle android: pass` (1817 modules), `bundle ios: pass` (1683 modules).

### Not verified

- No screen was rendered in light, dark or reduced-blur mode, at 360 px, with dynamic type at the maximum, or
  in right-to-left. AGENTS.md section 7 asks for all of these; none was done.
- The iOS modal presentation of Languages keeps the status bar spacer, which may leave extra space at the top
  of a page sheet. Inference from the code.
- On Android the tab bar sits outside the aurora's blur target, so it shows its fill without blur. Inference.
- The impact story image is not shown: a remote `url` would be a request outside the Http port and a Files
  `path` has no address a screen can reach. The well shows the prototype's gradient under the title.
- Saved articles show the last segment of the article id as their title; Study owns the article titles.
- Home opens a saved item with `/study?bookmark=<id>`, and Languages opens `/transfer`; neither route exists
  on this branch (T11 and T13).
- `Linking.openURL` for Give and the full story, `Intl.DateTimeFormat` on Hermes, and `Stack.Protected`
  redirects were not run on a device.
| `sim/study-service.test.ts`, written before the service change | `TypeError: services.study.originalOf is not a function` | 2 passed |
| `reads a string table key as a key, not as copy` in `scripts/checks/strings.test.ts` | `expected [ 'study.helps.notes', …(3) ] to deeply equal [ 'not.a key' ]` | 8 passed |
| `npm run checks` with the screens, before the scan change | `FAIL strings`: 96 findings, every one a dotted key such as `study.nav.next` | `87 screen and shared files hold no literal copy` |

### Decisions

- Routes: `/study` (tab, optional `reference`), `/study/library`, `/study/search`, `/study/article/<id...>`
  (catch-all, so article ids keep their slashes), `/study/story/<number>`. Share pushes
  `/share?kind=passage&ref=<reference>&language=<code>`, a route no task has built yet.
- The study service gains `books()`, `originalOf(book)` and `original(reference)`; the original-language
  text is a third reading choice, labelled with the Hebrew or Greek resource name, shown only once installed.
- Playback is not wired: no kernel module drives the Audio port. Proposal
  `docs/proposals/2026-09-29-audio-player.md`; until then the play control is disabled with the
  `failure.audio.unavailable` hint, and the download action works.
- Book names in the picker are the domain's English names, the same ones the passage carries.

### Not verified

- Nothing was rendered: light, dark and reduced-blur, 360 px width, dynamic type, RTL passages (Hebrew,
  Arabic, Urdu, Farsi), the Android blur target and the book picker modal are unseen.
- `textAlign: 'auto'` with `writingDirection` and the `direction` style for right-to-left passages is an
  inference about iOS and Android behaviour.

## 2026-09-29 T8 Feature services, preference owners and the partner invitation

Node v22.22.2. Everything below ran in Node through Vitest, the sim, the checks and the Metro bundle; nothing
ran on a phone and no screen exists yet (T10 to T12).

### Observed red, then green

| Test | Red | Green |
|---|---|---|
| ON-1, ON-2 (onboarding), ON-3, ON-4, HO-1 to HO-7, ST-1, ST-5 (library cards), ST-10, PA-1, PA-2, PA-3, PA-4, PA-6, SE-1, written before any feature service | each `Error [ERR_MODULE_NOT_FOUND]: Cannot find package '@features/about' imported from sim/services.ts` | `sim: 46 scenarios, 46 passed, 0 failed` |
| PA-2 with `invitationFirstDay = 4` (throwaway) | `FAIL PA-2 ... Expected values to be strictly deep-equal` | pass |
| PA-2 with a 30-day quiet period (throwaway) | `FAIL PA-2 ... Expected values to be strictly deep-equal` | pass |
| ON-3 with `home.name` in the preferences snapshot (throwaway) | `FAIL ON-3 ... the name is in no journal, snapshot or request` | pass |
| HO-2 ignoring the UTC offset (throwaway) | `FAIL HO-2 ... the hour and the date are local, not UTC` | pass |
| ST-10 without the `BookmarkRemoved` redo handler (throwaway) | `FAIL ST-10 ... Expected values to be strictly deep-equal` | pass |
| SE-2 type test (`src/shared/glass/names.test.ts`) with `GlassIconButton.label` optional (throwaway) | `names.test.ts(8,7): error TS2322: Type 'false' is not assignable to type 'true'.` | typecheck pass |
| `tests/intl-polyfill.test.ts` without the Arabic plural data (throwaway) | `AssertionError: expected { en: [ 'other', 'one', ... ] } to deeply equal ...` | 1 passed |
| `the invitation rule ... stays quiet for ninety days` (my own test setup was wrong: shown after the dismissal) | `expected { state: 'due', ... } to match object { shown: false }` | 3 passed |
| `app/_layout.tsx` importing `@lib/network`, added to the refused list after the allowance was removed | refused (`no-restricted-imports`) | `Tests 120 passed` in `boundaries.test.ts` |

The ST-5, HO and PA scenarios passed at their first run once the services existed; the throwaways above show
they fail without the behaviour they name.

### Decisions

- **Preference-shaped owners are kernel modules** (`preferences`, `bookmarks`, `partners`), not feature
  stores: a feature service sees only the kernel, so a `store.ts` has no port and cannot emit, and every value
  is written or read by several features. Exception and proposal:
  `docs/proposals/2026-09-29-preference-owners-in-the-kernel.md`. No feature has a `store.ts`.
- **Current content language** is `study.language`, one writer (`preferences`), set by Onboarding, Languages
  (LA-5) and read by every feature. Onboarding is needed while it is unset.
- **Last passage** is `study.lastPassage.<language>`, written by `preferences` when it observes
  `PassageOpened`, so replay rebuilds it from the verbatim events.
- **"Now"**: services that need the time take it from the caller: `home.greeting({ at, utcOffsetMinutes })`
  and `invitation(at)`. The screen passes `Date.now()` and the offset; the sim passes its clock. Emitted times
  still come only from the journal.
- **Typed text in replay**: `home.name` and `settings.locale` are journaled without a value; their redo
  journals the same event and stores nothing, and the snapshot shows neither, so the replayed snapshot matches
  (ON-3, SE-1).
- **Bookmarks carry the language** (`BookmarkAdded.language`), since Home words each saved item with it.
- **Invitation**: region from the Locale port's region or a US time zone; fifth distinct day of use from a
  `partners` checkpoint fold of `AppOpened` days; hidden ninety days after a dismissal; `InvitationShown`
  once per cycle. Inferences are listed in `docs/impact-stories.md`.
- **Impact stories**: one shipped story, a feed at a named constant with an undecided address, images
  downloaded beside and renamed over under `partners/images/`. New events `ImpactStoriesRefreshStarted`
  (redo) and `ImpactStoriesRefreshed`; new failure code `partners.invalid-feed`, step `impact-stories`.
- **Online signal**: `catalog.online()` exposes the Http port's offline signal so Home and Study can say a
  download waits for a connection.
- **Resource types** for the library cards and About are one classification, `resourceTypeOf` in
  `src/lib/catalog/resourceTypes.ts`.
- **Words**: `kernel.strings.words(locale)` binds a locale; each feature's `strings.ts` narrows the keys to its
  areas and binds the app locale from `preferences`. Size formatting uses `Intl.NumberFormat`, which lint keeps
  out of `src/lib`, so it lives in the three feature `strings.ts` that need it (settings, home, languages).
- **Exception closed**: the root layout's `@lib/network` allowance. `src/lib/kernel.ts` re-exports `hostOf`
  and `isAllowedUrl`; the lint layer admits only `@lib/kernel`, and a boundary test refuses `@lib/network`.
- **Appearance**: the root layout reads `appearance()` and `onAppearance` from the settings service; the
  system scheme and the reduced-blur default apply when no override is set.
- **Plural rules on Hermes**: `src/platform/intl.ts` loads the formatjs polyfills and CLDR plural data for the
  sixteen locales, imported first in `app/_layout.tsx`. That Hermes lacks `Intl.PluralRules` is an inference;
  the polyfill installs only when it is missing.
- **Trace stays reporting.** `--enforce` would fail on SH-1, SH-2, SH-4, SH-5 and DX-2 (Transfer and Share,
  in progress elsewhere), SE-2 (a test, not a scenario, since the sim renders nothing) and DX-4.

`npm run verify` exit 0: `Test Files 45 passed`, `Tests 459 passed`; `owns: 11 owners, 20 tables, 14
created by migrations, one writer each`; `5 checks, 0 pending, none failed`; `sim: 46 scenarios, 46 passed, 0
failed`; `trace: 51 Must requirements, 44 with a scenario, 1 with a test only, 6 unproven`; `contract: 20
fixture burritos, 0 failed`; `bundle android: pass`, `bundle ios: pass`.

### Not verified

- Nothing ran on a phone: the polyfill on Hermes, `Intl.DateTimeFormat` with `timeZone: 'UTC'` for the Home
  date on Hermes, the Kv and SQLite writes of the new modules on the platform adapters, and the root layout
  re-rendering on an Appearance change.
- **Audio streaming (ST-4)**: the fixtures carry no stream address, so Study offers only the downloaded clip
  or the audio pack download; `AudioView` has no streaming state yet.
- **Never modal (PA-2)** and **SE-2** beyond the type level are screen properties, for T10 to T12.
- The shipped impact story's body, its security note and its image await communications
  (`docs/impact-stories.md`). The BT Servant link is the prototype's placeholder, `https://unfoldingword.org`.
- The feed address `https://unfoldingword.org/app/impact-stories.json` is not published; PA-6 was proven
  against the sim serving that address.
- Six new strings were drafted in fifteen locales by an agent (`docs/strings-review.md`).
## 2026-09-29 F2 fixes from review 2: verify

- Red in the first full `npm run verify`: `sim/packs-streaming.test.ts` timed out at 5 s (6.6 s under the
  parallel run) on the 12 MB import. Each byte was hashed three times: the file-import peek, the unpack,
  and a second pass from disk. Changed after the Packs entry above was written: the peek reads metadata
  and licences only (`unpackArchive(..., { hash: false })` and `validateFacts(..., { contents: false })`),
  checksums are checked once on the bytes as they are written, and the check on disk before the rename is
  of each ingredient's size. The file is imported whole or not at all as before; a corrupt import now fails
  after `PackInstallStarted` with `pack.checksum-mismatch` instead of before it. The two heavy tests carry
  30 s and 60 s limits. Inference: three MD5 passes of a 220 MB pack in JavaScript on a low-end phone would
  have cost the better part of a minute.
- `npm run verify` exit 0: `Test Files 45 passed`, `Tests 516 passed`; knip clean; `owns: 8 owners, 26
  tables, 16 created by migrations, one writer each`; `provenance: 60 corpus values ... 164 pieces`;
  `strings: 405 keys in 16 locales`; `sim: 26 scenarios, 26 passed, 0 failed`; `trace: 51 Must
  requirements, 26 with a scenario, 2 with a test only, 23 unproven` (reporting only); `contract: 20
  fixture burritos, 0 failed` (live skipped, offline); `bundle android: pass`, `bundle ios: pass`.

## 2026-09-29 F2 fixes from review 2: what was fixed elsewhere, skipped or only considered

- Skipped, left to the release-wiring task as asked: finding 12 (`app.config` permissions and backups:
  expo-audio's microphone and foreground-service defaults, iCloud and Android backup of `packs/` and
  `uw.db`) and finding 13 (a failed boot leaves a blank screen in `app/_layout.tsx`).
- Considered, not changed: coarser timestamps for the reading trail in an exported journal. Replay (DX-3)
  rebuilds a device to the same snapshot from the recorded `at` of every event, so coarsening only the
  export breaks that equality, and coarsening at record time changes every module's time facts. The
  journal leaves the device only when a leader shares it (DX-2), and no event carries typed text. A
  proposal is the place to trade this off; `PRAGMA secure_delete` for notes is done.
- Duplication: the unfoldingWord-first order, `isRecord` in Catalog, the reading of a corpus kind and the
  byte joining in `src/lib/burrito` each have one home now. `isRecord` in `src/lib/telemetry/folds.ts` and
  `joined` in `src/platform/http.ts` remain: Telemetry is being changed on the Transfer branch, and the
  platform layer may not import lib values.

## 2026-09-29 F2 fixes from review 2: platform adapters

Typecheck and lint only; none of this ran on a phone, and the platform adapters cannot run in Node.

- Audio: a stream URL is resolved through the Http port before the player sees it: a `HEAD` request that
  follows redirects one hop at a time against the host allowlist (the Http adapter's own rule), and the
  player is handed the URL it landed on, re-checked against the policy. A refused hop is
  `http.host-refused`, no connection `http.offline`, a non-2xx answer `audio.unavailable`. Not verified: a
  host that answers `HEAD` with 405 cannot be streamed this way (the downloaded audio pack still plays),
  and a host could still redirect the player's own `GET` after a clean `HEAD`; downloading before playing
  would close that, at the cost of waiting.
- Files: `list` no longer walks each directory to size it (the port contract now says a directory's
  `bytes` is 0; `size` still sums one). Start-up garbage collection lists only the directories on the way
  to a recorded burrito.
- Db: `PRAGMA secure_delete = ON` after WAL, so a deleted group note is overwritten in the database file.

## 2026-09-29 F2 fixes from review 2: Corpus memory and full-text search

Node v22.22.2 (SQLite 3.51.2 in `node:sqlite`), in Node through Vitest and the sim. expo-sqlite bundles
SQLite 3.50.3 (`node_modules/expo-sqlite/vendor/sqlite3/sqlite3.h`), and 3.49.1 in its SQLCipher build;
the trigram tokenizer needs 3.34 and its `remove_diacritics` option 3.45, so both qualify. Not run on a
phone.

| Test | Red | Green |
|---|---|---|
| `sim/corpus-memory.test.ts` (vitest now runs with `--expose-gc`): a 22 MB aligned text of eight books, heap after `gc()` | `opening 8 books kept 49 MB against 8 MB for one` (limit 4 times one book) | 8 MB for one book, 18 MB for all eight, 18 MB after building the index |
| ST-9 extended: `indexWanted`, `dropIndex`, the cost read from nothing, a passage opening while the index builds, an audio pack leaving the index alone, a text update rebuilding it with `IndexBuilt` only, a removal keeping the wish and a reinstall building again, and Chinese words of two, three and four characters found mid-sentence | `corpus.indexWanted is not a function` | pass |
| `src/lib/corpus/source.test.ts`: `tokenizerFor` picks trigrams for `zh`, `zh-tw` and text with almost no spaces | no export | pass |

The ordering assertion in ST-9 (`IndexStarted`, `PassageOpened`, `IndexBuilt`) was not run against the old
code; that the old code put `PassageOpened` after `IndexBuilt` (reads waited on the queue the build ran in)
is read from the code.

Decisions:

- Parse caches: book-scoped values (a USFM book, a book's notes, word links or questions) live in one LRU
  of at most 4 entries and 32 MB of source bytes (always keeping the newest); everything else in an LRU of
  256. Inference, not measured on a real pack: at the review probe's 3.5 heap bytes per aligned USFM byte
  (47 MB for a 13.4 MB Psalms), the book cache is bounded near 110 MB, and a Psalms passage with its helps
  (roughly 18 MB of source, estimated) stays cached whole. Titles by language and the title index for links are memoized and rebuilt on change.
- The index is built book by book, parsed outside the caches, and written in batches of 100 rows, each
  its own transaction with one multi-row insert, so the platform database lock is released between
  batches. Builds run on their own queue; reads never wait for them.
- Each language's index has a generation. A build writes a new generation beside the old one, then in one
  transaction removes every other generation and records the new one, so search never sees a half-built
  index, and a crash mid-build leaves the old one (the stray rows go at the next build).
- Two FTS5 tables: `corpus_fulltext` (`unicode61 remove_diacritics 2`) and `corpus_fulltext_trigram`
  (`trigram remove_diacritics 1`). A language is indexed by trigrams when its base code is one of a list of
  languages written without spaces (Chinese varieties, Japanese, Thai, Lao, Khmer, Burmese, Tibetan,
  Dzongkha, Yi, Shan, Tai Dam), or when the first hundred entries hold fewer than one space per fifty
  letters. A query term shorter than three characters in a trigram index is matched with `LIKE` (a scan
  of that language's rows); longer terms go through `MATCH`.
- The wish for an index is a fact Corpus keeps: `corpus_index_wanted`, set by `reindex` and cleared by
  `dropIndex` (event `IndexDropped`, redo). `indexWanted(language)` exposes it. Migration
  `0101-corpus-fulltext` drops the old index (its table had no generation column) and keeps the wish, so
  an index built before this change is rebuilt on the next text install or `reindex`, not on start.
- The storage cost is estimated from the byte sizes Corpus already holds: verses from the books in scope
  (26 a chapter) capped by bytes over 120, text capped at 400 bytes a verse, times 3 for words or 6 for
  trigrams, plus 96 bytes an entry. The fixture's built index stayed under the estimate.

## 2026-09-29 F2 fixes from review 2: Packs installs by streaming, one directory per install

Node v22.22.2, in Node through Vitest and the sim; nothing ran against expo-file-system.

| Test | Red | Green |
|---|---|---|
| `sim/packs-streaming.test.ts`: a 12 MB aligned Psalms and Isaiah text imported from a file | with `src/lib/packs`, `src/lib/burrito` and `corpus.ts` from `a1c6cd9`: `expected 12034064 to be less than or equal to 262144` (the whole book read at once) | the largest read is 64 KiB, the largest write well under a quarter of the largest book, and the burrito on disk validates |
| `sim/packs-streaming.test.ts`: an update of `qaa_tn` touches no file of the ten burritos it keeps | same old code: `expected [ …(106) ] to deeply equal []` (every kept burrito read and copied) | no read, no write under a kept root, roots unchanged |
| `sim/packs-streaming.test.ts`: an archive that fits but would not fit unpacked | passes on the old code too (the full disk surfaced as `files.no-space` while writing) | refused as `pack.no-space` from the zip central directory before unpacking; nothing left under `packs/` |
| LA-7 rewritten: old release whole on each failure, the passage reads v1 while v2 downloads and v2 only after, kept roots unchanged, and three crash windows | old layout: `+ packs/language/qaa/unfoldingWord/qaa_tn/ingredients/` for the release directories; with the new layout and no Corpus reconcile yet: `files.not-found: packs/language/qaa/id-000005/unfoldingWord/qaa_tn/metadata.json` after the crash between the database row and the ingest | pass |
| `sim/adapters` contract: `list` is one level deep, a directory's `bytes` is 0 | memory adapter listed `inner` with 4 bytes | both adapters; `size` still sums a directory |

The crash windows are proven with `sim/crash.ts`: at a trigger (a database write, a file operation) every
later write on the device is refused, as if power went, and the device then restarts over the same
adapters. After the files are written and before the `packs` row: the old release stays, the new
directory is removed on start. After the row and before the Corpus ingest (the `PackInstalled` journal
row is refused, so the journal never holds it): the new release stays and Corpus catches up on start.
After the ingest and before the old directory is removed: the old directory is removed on start.

Decisions:

- Layout: `packs/{kind}/{language or pack}/{install}/{publisher}/{resource}`. `PackInstalled.burritos.root`
  is a new field kind, `path` (segments of letters, digits, `._+-`, no `..`, at most 256 characters).
- Unpacking: `src/lib/burrito/unpack.ts` reads the archive in 64 KiB ranges, inflates with fflate's
  streaming `Unzip`, appends each chunk to staging and hashes it with an incremental MD5, keeping only
  `metadata.json` and licence files in memory. Validation runs on those facts (`validateFacts`), then each
  listed ingredient is hashed again from disk before the rename; unlisted files are removed.
- A file import is read twice (once to learn its pack and check it, once to unpack); a catalog or peer
  archive once. A peer receipt may now be a path (`PeerReceipt` `{ ok: true, path }`) so Transfer can hand
  over the file it received instead of reading it into memory; the `archive` form still works.
- Free space: the unpacked size from the central directory is checked against free space before
  unpacking. A HEAD request before the download was tried and dropped: it consumed the scripted
  outcomes of the sim, and whether DCS answers HEAD on `sb/{tag}.zip` is unknown. A download that fills
  the disk still fails as `pack.no-space`.
- Corpus ingests a pack in one transaction, reads only burritos it has not seen (a root is never
  reused), waits for reads in flight before and after swapping, drops the pack if it cannot read it (so
  no entry points at a directory about to go), and on start reconciles its tables against the installed
  packs.
- Reads no longer wait behind the Corpus write queue; they see the library as it stands.

Not verified:

- expo-file-system on Android moves a directory by copy and delete when a rename fails
  (`CopyMoveStrategy.kt`, read in the review, not here). The rename of a new burrito from staging to its
  directory is therefore not atomic on such a device, but a crash mid-move leaves a directory no row
  names, which the next start removes; atomicity now rests on the database row.
- Peak memory on a phone. The sim bounds the size of reads and writes; the heap is measured in the
  Corpus test below.

## 2026-09-29 F2 fixes from review 2: Catalog

Node v22.22.2, in Node through Vitest and the sim. The live catalog was not reached (git.door43.org is
blocked here), so the paging parameters are from the Gitea and DCS API as I know it: `limit` and `page`, 50 a
page. That the DCS server honours `limit=50` is an inference.

| Test | Red | Green |
|---|---|---|
| `sim/catalog.test.ts`: pages of fifty until a short or empty page, with and without `X-Total-Count` | `refresh` stopped after one page with no total count | pass |
| `sim/catalog.test.ts`: dropped entries counted in the outcome and in `CatalogRefreshed` | no `dropped` | pass |
| `sim/catalog.test.ts`: two refreshes run one after the other, the last wins, and a replay of overlapping refreshes has no divergence | the older returned `catalog.superseded` with no `CatalogRefreshed`, which a replay could not reproduce | pass |
| `src/lib/catalog/catalog.test.ts`: `ne-x-kathmandu_OBS.v2` with language `ne-x-kathmandu` and tag `v2.0.1-2026` is keyed; a name with a space or `..` is not | undefined | pass |
| `src/lib/catalog/catalog.test.ts`: English names for 22 codes beyond the old table | 21 failed (the autonym came back) | pass |

- `CatalogRefreshed` gains `dropped` (a count, so no text enters the journal). Refreshes are serialized in
  Catalog, so `catalog.superseded` is gone: the code, its sixteen strings and its only emitter (grepped:
  no other reference).
- Field kinds widened: `resource` takes upper case and dots up to 64, `tag` up to 64, a language subtag up
  to 16 characters and six subtags. None admits a space, a slash or a leading dot.
- English names: `src/lib/catalog/isoNames.ts` holds every ISO 639-1 code and about 200 ISO 639-3 codes
  that Door43 publishes in or that I expect it to (South Asian, Philippine, African, Arabic varieties,
  Chinese varieties, Kurdish, Persian, Quechua), plus tags such as `zh-tw` and `pt-br`. Written from
  memory of ISO 639 reference names, not fetched from `td.unfoldingword.org` (blocked here); a name not in
  the table falls back to the autonym. Refreshing the table from `langnames.json` is a follow-up.

## 2026-09-29 F2 fixes from review 2: reading real releases

Node v22.22.2, in Node through Vitest and the sim; no real release was read (git.door43.org is blocked
here), so every format below comes from what I know of unfoldingWord and Door43 releases. That is an
inference, labelled as such where it matters.

| Test | Red | Green |
|---|---|---|
| `src/lib/corpus/tsv.test.ts`: nine-column notes, rows counted as read, `1:2a` and `2:front` | 3 failed: nine-column rows `[]`; `helpsRowCount` 2 for one readable row; `1:2a` undefined | pass |
| `src/lib/corpus/alignment.test.ts`: repeated words, gaps (`…`, `&`), the nth phrase past a shared word | 2 failed: `καὶ λέγει καὶ` attached `[0, 1]` | pass |
| `src/lib/corpus/usfm.test.ts`: `\d` kept, `\fig`, `\va`, `\vp`, `\ca` dropped | 2 failed: `titles` undefined; `A picture|src="x.jpg" ... Many say 3 of my soul.` | pass |
| `src/lib/corpus/links.test.ts`: `rc://*/obs/book/obs/01/01`, `rc://*/tn/help/obs/01/02`, `rc://*/obs/50`, `rc://*/bible/gen/01/02` | 1 failed: all unresolved | pass |
| `src/lib/corpus/readings.test.ts`: literal or simplified from the repository code, the burrito abbreviation, then its name; study helps | failed: no module | pass |
| ST-2 extended: a nine-column notes release and a repeated-word quote imported from files, and a psalm title | with `alignment.ts` from `b416757`: `+ 'and said'  - 'and said and'` | pass |
| ST-3 extended: `rlob` and `rsob` texts imported from files | with `ingest.ts` and `layout.ts` from `b416757`: `availableTexts` `[]` | pass |
| `sim/corpus.test.ts`: story questions from `qaa_obs-sq` carry `study: true` | `study` undefined | pass |

Decisions and inferences:

- Notes TSV: the current seven-column form (`Reference ID Tags SupportReference Quote Occurrence Note`) and
  the older nine-column form (`Book Chapter Verse ID SupportReference OrigQuote Occurrence GLQuote
  OccurrenceNote`) are both read, by header name. `front`/`intro` in the older columns is an introduction.
  A verse part (`2a`) is the verse. The row count in the corpus summary is of rows that parse.
- A quote is matched as a phrase: the verse's original words are put in an order that is the target
  text's order with each word's occurrences kept ascending (the source order is not in the aligned text;
  this is an approximation), and the nth contiguous match of the quote is taken, or the nth match with
  gaps when there are fewer contiguous ones. `…`, `...` and `&` separate the parts of a quote.
- Literal or simplified: pinned codes `ult ulb glt rlob irv ayt` are literal, `ust udb gst rsob ueb` are
  simplified, read from the repository name after the language, then from the burrito abbreviation;
  otherwise a burrito named with a word for simplified, dynamic or easy (in the sixteen locales' languages)
  is simplified; anything else is literal. `irv` (Hindi and Bengali Indian Revised Version) and `ayt`
  (Indonesian Alkitab Yang Terbuka) being literal, and `rlob`/`rsob` being the Russian literal and
  simplified open Bibles, are inferences from memory of DCS; `ar_nav` and `fa_opcb` are not pinned because
  I could not place them with confidence.
- `\d` before the first verse is the chapter's title (Psalm superscriptions), shown in `PassageText.titles`
  when the passage includes verse 1; `\d` inside a verse stays in its text.
- Study Notes and Study Questions stay in the notes and questions of a passage or story, now with
  `study: true` (repository codes `sn`, `sq`, `obs-sn`, `obs-sq`).
- The unfoldingWord-first order is `comparePublishers` in `src/lib/order.ts`, used by Catalog and Corpus;
  `isRecord` in Catalog comes from `src/lib/burrito/metadata.ts`; the reading of a corpus kind is
  `readingOfKind`.

## 2026-09-29 F2 fixes from review 2: Strings

Node v22.22.2, in Node through Vitest and ESLint; nothing ran on a phone.

| Test | Red | Green |
|---|---|---|
| `scripts/checks/plural.test.ts`, written before `src/lib/strings/plural.ts` | `Cannot find package '@lib/strings/plural'` | 32 passed: each of the sixteen locales picks the same category as Node's `Intl.PluralRules` over 0 to 2,399, round millions and six decimals, and lists the same categories |
| `src/lib refuses ... new Intl.PluralRules(locale)` (two cases moved from "allows" in `scripts/eslint/boundaries.test.ts`) | `expected false to be true` for both | pass, after the `PluralRules` allowance left `scripts/eslint/lib-globals.ts` |

- `Strings.plural` selects the category from the CLDR rules held as data, so Hermes needs no `Intl`.
  `npm run checks` asks each locale for the categories of the same table.
- `ru` and `ar` Formation words and `ru` `movement.discourse` changed; the `es-419`, `fr` and `pt-BR` `many`
  forms were reviewed and kept. Reasons in `docs/strings-review.md`.
- Not verified: Hermes itself (no phone run); the new words by a native speaker.

## 2026-09-29 T6 Formation

Node v22.22.2. Everything below ran in Node through Vitest, the sim and the checks; nothing ran on a phone
and no screen was rendered.

### Observed red, then green

| Test | Red | Green |
|---|---|---|
| `reads copy tables as copy, not as SQL writes` in `scripts/checks/owns.test.ts` | `TypeError: writerSources is not a function` | 3 passed |
| `npm run checks` with a throwaway `src/lib/strings/throwaway.ts` holding `'Update when you are ready'` | old scan: `FAIL owns ... src/lib/strings/throwaway.ts writes when, which no one owns` | new scan: `pass owns`; throwaway removed |
| FO-1 to FO-6, written before `src/lib/formation` existed | each `FAIL`, e.g. FO-1 `Cannot read properties of undefined (reading 'tracks')` | 6 pass |
| DX-3 with the `GroupCreated` redo handler removed (throwaway) | `FAIL DX-3 ... Expected values to be strictly deep-equal` | pass |
| FO-4 with the group name added to the snapshot positions (throwaway) | `FAIL FO-4 ... the snapshot never holds the group name Tuesday group` | pass |

A third throwaway emitted `SessionNoteSaved` with the note text in its payload. FO-6 stayed green because
the journal refused the event (the schema has no text field), so the note never reached the journal. That
shows the schema guard, not the scenario, catching the leak.

### Decisions

- Formation reads Corpus through `corpusView(files, db)` in `src/lib/corpus/view.ts`. This is a read-only
  library over Corpus's own tables, using Corpus's own assemble functions, so Formation parses nothing. It
  emits no `StoryOpened` or `ArticleOpened`.
- A position's movement is one of the five movements. Drafting, checking and conclusion are session
  content, not positions. Training positions have no movement. `PositionChanged.movement` is an optional
  literal field, the first of its kind in `src/lib/domain/events.ts`.
- The active group lives in Formation's own `formation_state` table. Creating the first group, and
  starting, advancing or completing with a group, makes it active; `activate` (`GroupActivated`) sets it
  explicitly. Deleting it hands the role to the earliest remaining group.
- Replay of typed text follows `docs/replay.md` rule 3. `GroupCreated`, `GroupRenamed` and
  `SessionNoteSaved` redo with an empty stand-in for the name or note. The snapshot shows counts and
  positions by id only, so it cannot tell a real name from the stand-in.

`npm run verify` exit 0: `Test Files 39 passed`, `Tests 419 passed`; `owns: 8 owners, 19 tables, 13
created by migrations, one writer each`; `5 checks, 0 pending, none failed`; `sim: 26 scenarios, 26
passed, 0 failed`; `trace: 51 Must requirements, 26 with a scenario, 2 with a test only, 23 unproven`;
`contract: 20 fixture burritos, 0 failed`; `bundle: skipped`.

### Not verified

- Story audio: no pinned or provisional flavor carries audio for a story, so `session.play.audio` is always
  `{ state: 'not-available' }`.
- The `not-in-english` fallback state (English movements installed but missing the story) has no test,
  because the fixtures give English movements for every fixture story.
- A Formation read during a Corpus update can see the gap between Corpus's two transactions. Read from the
  code, not tested.
- The question lists are an inference: the list items of a movement, or else its paragraphs. No real
  five-movement content has been read.

## 2026-09-29 M6 merge of Strings (T7a) onto Catalog, Packs, Corpus and F1

Node v22.22.2. Everything below ran in Node through Vitest, the sim and the checks; nothing ran on a phone
and no screen was rendered.

- `git merge --no-ff t7a-strings` conflicted in this file, `scripts/checks/strings.check.ts` (T7a's check
  replaces the pending stub) and `src/lib/kernel.ts` (both sides kept; the registry pin in
  `sim/kernel.test.ts` and the kernel row in `docs/exceptions.md` gain strings).
- Red after the merge: typecheck, because `failure.*` in `src/lib/strings/en/failures.ts` lacked the four
  codes added on main (`http.cancelled`, `kernel.not-owned`, `kernel.observer-failed`, `corpus.unreadable`).
  Worded in English and the fifteen other locales; listed in `docs/strings-review.md`.
- Red next: the owns check read `update its records` and `Update when you are ready` as SQL writes to tables
  `its` and `when`. Both English strings reworded; the check is unchanged.
- `npm run verify` green: 36 test files, 401 tests; 5 checks pass (strings: 406 keys in 16 locales, each
  complete); sim 20 of 20; trace reports 30 Must requirements unproven (reporting only); contract 20
  fixture burritos, live skipped offline; bundle skipped, no `app/_layout.tsx` yet.
- Not verified: the new translations by a native speaker; any screen showing them.

## 2026-09-29 M5 merge of Corpus (T5) onto Catalog, Packs (T4) and F1

Node v22.22.2. Everything below ran in Node through Vitest, the sim and the checks; nothing ran on a phone,
against expo-sqlite or expo-file-system, and no screen was rendered.

### Merge

`git merge --no-ff t5-corpus` conflicted in five files, each kept from both sides: `src/lib/kernel.ts`
(telemetry, catalog, packs, corpus), `src/lib/domain/failures.ts` (the pack codes and `corpus.unreadable`),
`sim/kernel.test.ts` (the registry pin gains corpus; the F1 owns test stays), this file (F1, T4 and T5
entries), and `scripts/checks/provenance.check.ts` (T5's real check replaces the pending stub). Adapted to
F1: `DbSession`/`Row` became `DbTransaction`/`DbRow`; five `localeCompare` calls in `src/lib/corpus` became
`compareText`. `npm install` left `package-lock.json` unchanged (T5 already locked marked and yaml);
`rm -rf node_modules && npm ci` then installed cleanly.

### The seam

- Corpus `observe`: `PackInstalled` → `ingest({ pack, burritos })`, `PackRemoved` → `drop(pack)`, both
  returned as promises so the Packs emit resolves only after the corpus shows the change.
- `RowId` in `src/lib/burrito/flavors.ts` is now `ResourceRow` from `src/lib/domain/pack.ts`, so the event
  payload is the ingest source with no mapping.
- `corpus.describe()` and the directory walk in `src/lib/corpus/source.ts` (with its own `packsDirectory`,
  `packDirectory` and `unrecordedCommit`) are removed. Grepped `describe(`, `describePack`,
  `packDirectory` and `unrecordedCommit` across `src`, `sim` and `scripts`: the only callers were
  `sim/corpus-fixtures.ts` and tests.
- ST-2 to ST-9, `sim/corpus.test.ts` and the provenance check install through `packs.installFromCatalog`
  (helper `sim/install.ts`) or `packs.install(fromFile)`; removals go through `packs.remove`.
  `sim/corpus-fixtures.ts` is deleted after a grep found no remaining reference.

### Observed red, then green

| Test | Red | Green |
|---|---|---|
| ST-2 after the merge, before the seam | `files.not-found: packs/language/qaa/unfoldingWord/qaa_ult/metadata.json does not exist`: on restart Packs cleans a pack its database never recorded, so content written beside Packs vanished | pass |
| `corpus follows Packs ... (LA-2, LA-6, LA-7, PRD 8.5)` in `sim/corpus.test.ts` | With the `PackRemoved` reaction removed: `expected [ 'qaa' ] to deeply equal []`, and ST-5 and ST-9 failed. With `PackInstalled` ignored for a pack already ingested: `expected [ 'v1' ] to deeply equal [ 'v2' ]` (update showed the old release) | 12 passed |
| DX-3 | New assertions: the library device reindexes and opens a passage after its update and removal; the replayed snapshot carries `modules.corpus` with languages qaa and qab and the qaa index, and one notes release | pass |

`npm run verify` exit 0: `Test Files 34 passed`, `Tests 380 passed`; `owns: 6 owners, 16 tables, 10 created
by migrations, one writer each`; `provenance: 60 corpus values rendered from every pack in the fixture
catalog, installed through Packs, 164 pieces, each with a CC BY-SA 4.0 licence`; `5 checks, 1 pending, none
failed`; `sim: 20 scenarios, 20 passed, 0 failed`; `trace: 51 Must requirements, 20 with a scenario, 1 with a
test only, 30 unproven`; `contract: 20 fixture burritos, 0 failed` (live skipped, offline); `bundle: skipped`.

### Not verified

- A crash between the Packs swap and the `PackInstalled` emit leaves Packs and Corpus disagreeing; Corpus
  `start` rebuilds from its own tables and does not reconcile against `packs.installed()`.
- A thrown ingest is caught inside Corpus and recorded as `corpus.unreadable` with the pack; the path is
  proven only by calling `ingest` directly with an unreadable root, since Packs verifies every burrito first.
- An update drops a pack's corpus rows and writes the new ones in two transactions (read from
  `src/lib/corpus/corpus.ts`, not tested for a crash): a crash between them leaves the pack out of the corpus
  until it is installed again. Async reads wait for a pending ingest; the synchronous `summary()`,
  `languages()` and snapshot could see the gap, which no test exercises.
## 2026-09-29 T9b platform adapters and the composition root

Node v22.22.2. Everything below ran in Node through Vitest, lint, typecheck and `expo export`. **Nothing ran on a
phone**: every platform adapter is typechecked and bundled, none has executed. Device run pending.

### What ran

- `src/platform/`: one adapter per port (clock, ids, files, db, kv, http, audio, share-sheet, locale, transport),
  `createPlatformPorts(policy)`, `discoverMigrations()` and `reducedBlurByDefault()`. `app/_layout.tsx` creates
  the kernel once with them, starts it, and provides it through `KernelProvider` in `src/shared/kernel`.
- `npm run bundle` with `app/_layout.tsx` and no route file: `bundle android: pass, Android Bundled 12078ms
  node_modules/expo-router/entry.js (1425 modules)`, `bundle ios: pass, iOS Bundled 11945ms ... (1291 modules)`.
  An unminified `expo export --platform android --no-bytecode` holds all four migration ids and
  `CREATE TABLE packs`, so `require.context` found `migrations/` on the device path, plus `redirect:'manual'`,
  `credentials:'omit'`, `BEGIN IMMEDIATE` and `uw-preferences.db`.
- `sim/adapters/contract.ts`, the port contract: 16 cases over Files, Db (with FTS5), Kv, Http, Clock, Ids,
  Locale, Audio and Transport, framework-free so a device harness can run it against `createPlatformPorts`.
  `sim/adapters/contract.test.ts` runs it against the memory adapters: pass. Observed red once: with the memory
  `readRange` throwing past the end of a file, "reads ranges clamped to the end ..." failed; restored. The
  second test replaces `rename` with one that overwrites and sees exactly the rename case fail.
- `src/platform/discover.test.ts`: migrations from both reserved locations in code-point order; refuses a
  non-migration, a mismatched id and a repeated id.
- Lint: with the `app root` layer back to `^@lib/(?!kernel$)`, `boundaries.test.ts` failed "app/_layout.tsx
  allows import { isAllowedUrl } from '@lib/network'" and `eslint app/_layout.tsx` reported the import; restored.

`npm run verify` then returned green (exit 0): 28 test files, 336 tests; `5 checks, 2 pending, none failed`;
`sim: 12 scenarios, 12 passed, 0 failed`; `trace: 51 Must requirements, 12 with a scenario, 1 with a test
only, 38 unproven`; `contract: 20 fixture burritos, 0 failed` (live skipped, offline); bundle both platforms
pass.

### Decisions later tasks follow

- **How a screen reaches its service.** A feature's `service.ts` exports `createXService(kernel: Kernel)`, pure
  over the kernel, which the sim can call directly. A screen calls `useService(createXService)` from
  `@shared/kernel`, which builds the service once per kernel and caches it. Nothing lists services;
  `src/features/_template/` shows the shape.
- **Reduced blur.** On by default on Android before API 31 (no RenderEffect blur before Android 12), off
  otherwise; `reducedBlurByDefault()` in `src/platform/display.ts`. No device model or identifier is read. The
  leader's override and the theme override enter through the root layout's `Appearance` value when T8's Home
  store holds them.
- **Http.** Redirects are followed by hand (`redirect: 'manual'`, at most five hops), each hop checked against
  the allowlist before it is requested; `url` in the response is the last hop. `timeoutMs` is an idle timeout,
  reset on every hop and chunk, so a large download is not cut off while bytes arrive. No cookies are sent
  (`credentials: 'omit'`). A thrown fetch is `offline` unless the adapter timed it out or it was cancelled. A
  download streams to Files in 1 MiB appends; `resumeFrom` sends `Range` and, when the server answers 200
  anyway, skips the bytes already on disk, so the result is 206 either way, as in the memory adapter.
- **Files** live under `Paths.document/device/`, so SQLite's own directory is never listed. **Db** is one
  connection with the memory adapter's queue, so a transaction is never interleaved; FTS5 is compiled into
  expo-sqlite by default on both platforms (`expo.sqlite.enableFTS` unset). **Kv** is `expo-sqlite/kv-store`
  in its own database file, so preferences need no MMKV.
- **ShareSheet** appends one line per provenance (`title · publisher/resource tag · licence`) that the text does
  not already carry.

### Not verified

- No adapter has run. On a phone, run `runPortContract` from `sim/adapters/contract.ts` against
  `createPlatformPorts` with an `http` fixture on `git.door43.org`, and record it here. In particular unverified:
  expo-file-system `move` onto a free path for a directory, `FileHandle` offsets, `adopt` from an Android
  `content://` URI, `Paths.availableDiskSpace`; expo/fetch manual redirects returning the 3xx with its
  `Location` on both platforms, body streaming, and `Range`; expo-sqlite blobs and FTS5 in a release build;
  expo-audio load and end events.
- Android file shares go through expo-sharing, which carries no text, so an audio file shared on Android has no
  provenance line (SH-5). iOS shares the file and the text together. Open for the Share task.
- expo-file-system's Android manifest merges `READ_EXTERNAL_STORAGE` and `WRITE_EXTERNAL_STORAGE` (max SDK 32);
  PRD section 7 allows storage only as the platform requires, so T13's `app.config` should block both unless
  file import needs them. expo-network adds `ACCESS_NETWORK_STATE` and `ACCESS_WIFI_STATE`; expo-audio adds
  `MODIFY_AUDIO_SETTINGS`. No location permission is added by any of them.
- Transport is unavailable on phones until `docs/proposals/2026-09-29-transport-radio.md` is decided.
- The template screen and the root layout were not rendered, in light, dark or reduced blur.

## 2026-09-29 F1 foundation review fixes

Node v22.22.2. Everything below ran in Node through Vitest, the sim, the checks and `expo export`; nothing
ran on a phone and no screen was rendered.

### Checks and scenarios observed red, then green

Each red below was provoked by a throwaway edit or file, reverted before the green run.

- lint: with the T4 eslint config and rules restored, the new boundaries.test.ts cases: "Tests 49 failed | 67 passed (116)" (device modules, app layers, @design-system, dot segments, import()/require/import type, fetch globals, Intl/localeCompare/Function/eval/queueMicrotask/import.meta/Math alias/WeakRef, .mts/.cts/.jsx). With the new config: 116 passed. Also the new lib-purity syntax rule found 9 real uses of localeCompare in src/lib (catalog/languages, catalog/normalize, migrate, packs/install, packs/packs) -> compareText in src/lib/order.ts.
- #5: events.test 'keeps names out of preferences, failure contexts and ids (DX-1)' against the T4 domain files: 'AssertionError: expected true to be false' (PreferenceChanged home.name value 'Jesse' accepted); green after preferences.ts, closed failure-context kinds and minted-id shape.
- #3: sim/kernel-reactions.test.ts "holds an emit made before start..." with `await loaded` removed from journal.append: FAIL (1 failed | 10 passed); green with the gate. Also INSERT OR REPLACE -> INSERT so a reused seq fails loudly instead of overwriting.
- #4: "never counts backwards when old events drop..." with telemetry folding from an empty baseline: FAIL; green with the checkpoint baseline.
- #9: "resolves an emit only after every observer..." with onEntry fire-and-forget: FAIL; green awaited.
- #11: "lets a module write only the tables, directories and preference keys it owns" with raw files/db/kv handed to modules: FAIL; green scoped.
- #4 DX-3: the new bounded case (limit 8, dropped 4) with telemetry folding from an empty baseline: 'FAIL DX-3 ... 2 !== 6'; green with the baseline carried in the export and resumed in replay.
- #12 archive limits: archive.test "refuses an archive that unpacks past its limits" is new API (limits param); with the T4 unzipSync reader the 4 MB-of-zeros entry in a <10 kB zip unpacked whole. Streaming reader (fflate Unzip + UnzipInflate) verified against a zip with data descriptors written by Python zipfile to a non-seekable stream (both entries read, 700 and 6000 bytes) and the fixture archives.
- #12 intake: SH-3 with importFile removed from the Packs API: 'FAIL SH-3 ... opened.kernel.packs.importFile is not a function'; green with Files.adopt + packs.importFile.
- #13/#14: validate.test with the T4 validate.ts and flavors.ts: 4 failed | 37 passed (provisional rows admitted by default; Academy without config.yaml accepted; ingredient keys ../metadata.json, README.md etc accepted; meta.version 0.2.0/2.0.0/latest accepted). Green after.
- #14 contract: with the tn fixture mapped to questions, `npm run contract` printed 'FAIL sb/unfoldingWord/qaa_tn/v1.zip: notes ... expected questions', 'contract: 20 fixture burritos, 1 failed'.
- #15: SH-3 went red once on the unified Provenance (released now part of provenance), expectation updated.
- #16 owns: with a throwaway migration creating `throwaway` and a throwaway src/lib/catalog/throwaway.ts holding 'INSERT INTO journal ...': `npm run checks` -> 'FAIL owns ... table throwaway is created by a migration and owned by no one' and 'src/lib/catalog/throwaway.ts writes journal, which kernel owns in src/lib/journal'. Removed; pass: 5 owners, 7 tables, 6 created by migrations.
- #16 network: with "axios" added to package.json dependencies (not installed): 'FAIL network ... axios opens connections itself ...' and '... no line in docs/dependencies.md'. Reverted; pass: 16 runtime dependencies, 582 locked production packages scanned.
- #16 provenance/strings: with empty src/lib/corpus and src/lib/strings directories: both FAIL ('src/lib/corpus exists, so this check must now run for real ...'). Removed.
- #16 typecheck: tsconfig.lib.json include pointed at nothing: 'typecheck tsconfig.lib.json: FAIL error TS18003: No inputs were found' (was 'pending' in T1). Reverted.
- #16 trace: a copy of HO-8 named HO-88.typo.ts: 'FAIL scenarios named for no Must requirement in docs/PRD.md: HO-88.typo.ts', exit 1. Removed. Trace now reports scenarios and test-only proof separately (12 with a scenario, 1 with a test only, 38 unproven).
- #17: with a throwaway app/_layout.tsx (expo-router Stack, importing @lib/order, @shared/glass and @shared/fonts) and app/index.tsx, `CI=1 npx expo export --platform android --output-dir <scratchpad>`: 'Android Bundled 9685ms node_modules/expo-router/entry.js (1458 modules)', Hermes bytecode bundle, all 18 design-system fonts emitted as assets; `--platform ios`: 'iOS Bundled 18021ms ... (1324 modules)'. So Metro and Babel handle "type": "module" and the tsconfig path aliases with no babel.config or metro.config. `npm run bundle` skipped with no app/, passed both platforms with a minimal app/, and failed both with 'Unable to resolve module @lib/does-not-exist' when the layout imported a missing alias. Throwaway files removed.
- #18: pressGate.test 'goes inert synchronously ...' with the gate never marking itself pending: FAIL (1 failed | 2 passed); green after. Glass rendering was not run (no device, no react-native-web harness): the gate, hitSlop and minHeight are unverified on screen.
- minor Jude 5: reference.test with the T4 parser: 1 failed | 5 passed ('Jude 5' refused); green after (a bare number above 1 in a one-chapter book is a verse; 'JUD 1' stays the chapter).
- minor css-tokens: css-tokens.test 'refuses an at-rule it does not read' with the T9a parser: FAIL; green after, and the real tokens still pass.

`npm run verify` then returned green (exit 0): 26 test files, 330 tests; `5 checks, 2 pending, none failed`
(owns and network now run for real; provenance and strings fail as soon as `src/lib/corpus` and
`src/lib/strings` exist); `sim: 12 scenarios, 12 passed, 0 failed`; `trace: 51 Must requirements, 12 with a
scenario, 1 with a test only, 38 unproven`; `contract: 20 fixture burritos, 0 failed` (live skipped, offline);
`bundle: skipped, app/_layout.tsx does not exist yet`.

### What later tasks must follow

- A module's `ctx.ports` is scoped: the clock has `dayOf` only; `ids.next()` throws on a second mint before an
  event carries the first, and `emit` throws on an event that drops it; `db`, `files`, `kv` and
  `http.download` refuse writes outside the module's `owns` with `kernel.not-owned`; audio URLs go through the
  host allowlist. Reads are not scoped.
- `observe(entry)` may be async and is awaited by the `emit` that appended the entry; it never sees entries
  reloaded at start, so a module rebuilds from its own tables in `start`. A thrown reaction becomes
  `Failure { code: 'kernel.observer-failed', context: { observer, type, cause } }`.
- A module may declare `checkpoint: { initial, step }`, a fold the journal applies to the events it drops; the
  module reads it through `ctx.baseline()`. The journal export is version 2 and carries `baseline`.
- A Failure context is a closed record (`failureContextKinds`); a new key or step is a line in
  `src/lib/domain/failures.ts`. An `id` field takes only a minted id. `PreferenceChanged.key` comes from
  `src/lib/domain/preferences.ts`; T8 adds its keys there.
- Files: `readRange`, `appendBytes`, `adopt(external, path)`. Http: `cancel` token (`createCancellation` in
  `src/lib/cancel.ts`), `resumeFrom` on downloads, a `cancelled` outcome and a required final `url` on every
  response. T9's platform Http must report the URL it landed on after redirects (the guard refuses one off the
  allowlist); T9's Files must implement the three new methods, `adopt` copying from a `file://` or
  `content://` URI the system handed over.
- `validate` admits only `pinnedRows` unless handed rows; runtime code uses `packRows`, fixtures `fixtureRows`.
- `kernelModules` gains one line per module until the scaffold PR merges (`docs/exceptions.md`), with the pin
  in `sim/kernel.test.ts`.
- T8 adds `--enforce` to the trace script; trace already fails on a scenario named for no Must requirement.
- Migrations apply in code-point order of their ids (`compareText`), whatever the host locale.

### Not verified

- Nothing ran against a platform adapter; the streaming archive read is proven on fixture archives and one
  zip with data descriptors, not on a go-rc2sb release (the network to git.door43.org is blocked here).
- The Packs download still lands the whole archive through `Http.download` and decompresses kept files into
  memory; only the archive bytes are now read in 1 MiB ranges. Streaming the download itself and writing each
  entry as it inflates is a follow-up for the platform adapters.
- The glass press gate, hitSlop, GlassInput growth and the hidden decorative drawings were not rendered in
  light, dark or reduced-blur, and not tried with a screen reader.
- Android `GlassBlur` still needs a `BlurTarget` ancestor (an `AuroraField`) to blur; T10 must place one.
- `docs/architecture.md` still lists `StepCompleted`; the code and tests say `MovementCompleted`, the
  CONTEXT.md word. The architecture doc needs a human edit.
- Device discovery by reserved filename (stores, services, migrations) will need Metro's `require.context`
  in `src/platform`, which the static-import lint rule leaves open there; not yet written.
## 2026-09-29 T7a strings

Node v22.22.2 (ICU 78.2). Everything below ran in Node through Vitest and `npm run checks`; nothing ran on a
phone, and no screen exists yet to render a string.

### The strings check, observed red once

One throwaway run broke each rule at once: `common.close` deleted from `es-419.ts`, `{language}` renamed
`{idioma}` there, the `many` form of `home.download.ready` removed, `state.upToDate` in English rewritten as
`Everything is up to date — unfoldingword & more!`, and a throwaway `src/features/red/screens/RedScreen.tsx`
holding JSX text, a literal `accessibilityLabel` and a prose constant. `npm run checks` printed:

```
FAIL     strings: Every locale lists every key, the copy follows the voice rules, and no literal copy in app/, src/features/ or src/shared/ bypasses the string table
         en: state.upToDate has an exclamation mark
         en: state.upToDate has an em dash
         en: state.upToDate writes unfoldingword; the name is unfoldingWord
         en: state.upToDate uses &; spell out and
         es-419: common.close is missing; write a translation or null
         es-419: state.notDownloaded.action uses {idioma}, which English does not
         es-419: home.download.ready needs the plural forms many
         src/features/red/screens/RedScreen.tsx:2 has the literal "Choose your language"; use onboarding.choose
         src/features/red/screens/RedScreen.tsx:2 has the literal "Try this now"; add it to src/lib/strings
         src/features/red/screens/RedScreen.tsx:4 has the literal "Continue in English"; use onboarding.english
```

The first version of the scan crashed on that run (`node.parent` is undefined on the source file); fixed before
the run above. The throwaways were reverted and the check returned
`pass strings: 402 keys in 16 locales (... every locale 402/402); 33 screen and shared files hold no literal copy`.
A missing failure-code string is refused by the type of `src/lib/strings/en/failures.ts` before the check runs.

Tests at the interface were observed red by two throwaway edits, reverted: the English fallback removed from
`t` (`expected 'nav.study' to be 'Study'`) and `es` mapped to `en` in `resolveLocale`
(`expected 'en' to be 'es-419'`).

`npm run verify` then returned green (exit 0): 24 test files, 255 tests; `5 checks, 3 pending, none failed`;
`sim: 12 scenarios, 12 passed, 0 failed`; `trace: 51 Must requirements, 13 proven, 38 unproven`;
`contract: 20 fixture burritos, 0 failed` (live skipped, offline).

### Not verified

- All fifteen translations are machine-authored and unreviewed; `docs/strings-review.md` lists what needs a
  native speaker. Complete means every key has a value, not that the value is right.
- Plural selection uses `Intl.PluralRules`. Hermes' documented Intl coverage does not list `PluralRules`
  (inference from its documentation, not run on a device); if it is absent on the phone, the platform layer
  must install a polyfill such as `@formatjs/intl-pluralrules` before the kernel starts, or `plural` throws.
- The check's plural categories come from Node's ICU; a different ICU on a device could select a category the
  table does not carry, in which case `plural` uses the `other` form.
- No RTL layout, Nastaliq line height or Burmese shaping was rendered.
- No screen calls the table yet, so which keys are unused is not checked.

## 2026-09-29 T4 catalog and packs

Node v22.22.2. Everything below ran in Node through the sim and Vitest; nothing ran on a phone.

### Scenarios observed red, then green

The Catalog and Packs internals were drafted before the scenarios were run, so the first red run was against
the kernel with `catalog` and `packs` left out of `kernelModules`: `sim: 12 scenarios, 1 passed, 11 failed`,
each with `Cannot read properties of undefined (reading 'refresh')` (LA-1: `reading 'languages'`). Each
scenario was then observed red against the behaviour it guards, by a throwaway edit reverted before the green run:

| Scenario | Regression | Observed |
|---|---|---|
| `LA-2.language-pack-all-text` | `comparePublishers` sorts publishers plainly | `FAIL ... unfoldingWord is listed first` (`Door43-Catalog` came first) |
| `LA-2`, `LA-6`, `LA-7` | First draft left `packs/.staging/` and `packs/.old/` behind | `FAIL ... nothing is left staged`; fixed by clearing both after every install |
| `LA-6.storage-sizes-remove` | First draft listed storage in install order | `FAIL ... Expected values to be strictly deep-equal` (`language:qaa` before `image:obs`) |
| `LA-7.update-opt-in-atomic` | `swapIn` does not move the old pack back when the move of staging fails | `FAIL ... files.not-found: packs/language/qaa/unfoldingWord/qaa_tn/ingredients/tn_RUT.tsv does not exist` |
| `LA-7.update-opt-in-atomic` | `recoverPacks` never restores `packs/.old/{id}` | `FAIL ... a pack moved aside when the app stopped is restored on start` |
| `DX-3.replay-rebuilds-snapshot` | No redo handler for `PackInstallStarted` | `FAIL ... Expected values to be strictly deep-equal` on the divergence list |
| `SH-3.import-burrito-file` | Every file under `ingredients/` kept, listed or not | `FAIL ... a file the metadata does not list is not installed` |

Tests at the interfaces also found one defect: two quick calls to `installFromCatalog` both installed the whole
pack, because what was missing was decided before the install queue (`sim/packs.test.ts`, "serializes
installs", received `install: "id-000002"`). The decision now happens inside the queue.

`npm run verify` then returned green (exit 0): 22 test files, 234 tests; `5 checks, 4 pending, none failed`;
`sim: 12 scenarios, 12 passed, 0 failed`; `trace: 51 Must requirements, 13 proven, 38 unproven`;
`contract: 20 fixture burritos, 0 failed` (live skipped, offline).

### Changed beyond the new files

- `sim/adapters/files.ts`: `rename` now refuses an existing target, as expo-file-system's move does, and
  `failRename(prefix)` scripts one refused rename. The pack swap moves the current pack to `packs/.old/`, moves
  staging in, and deletes the old copy; on start, a pack missing from `packs/` with a copy under `packs/.old/`
  is restored, staging and `.old` are removed, and a pack directory the database never recorded is removed.
  Only the adapter's own test relied on replace-on-rename.
- `sim/adapters/http.ts`: `hold(prefix)` keeps matching requests waiting until released (ON-2 progress).
- `sim/world.ts` serves every fixture route by default; `world.fixtures.publish(publisher, resource, tag)`
  serves a newer release and a catalog that lists it (HO-8, LA-7). `sim/fixtures/archive.ts` is split out of
  `generate.ts` so `publish` builds an archive with the same function as `npm run fixtures`; the fixtures test
  still rebuilds the checked-in bytes exactly.
- `sim/peer.ts` is a fixture `PeerSession` standing in for T7's Transport.
- `src/lib/domain/events.ts`: a bounded list-of-records field kind; `PackInstallStarted.releases`,
  `PackInstalled.burritos`, and `PackInstallProgressed` (follows, at most ten per install).
- `src/lib/domain/release.ts`: `releaseKey` is `{publisher}/{resource}@{tag}`, since a resource is the DCS
  name, which already carries the language (`qaa_ult`); nothing called it before.
- `eslint.config.ts` and `.prettierignore` ignore `.claude/`: the parallel T5 worktree's files turned lint red.
- `scripts/checks/owns.check.ts` still pending for T8; kernel modules are checked by a test in
  `sim/kernel.test.ts` (every created table has one owner, no table or directory claimed twice).

### Not verified

- Nothing ran against expo-file-system, expo-sqlite or the network. The swap assumes the platform move fails
  on an existing target and that `mkdir` is idempotent with intermediates; T9's adapters must hold to that.
- The DCS catalog's paging: the module follows `page=2..` while `X-Total-Count` says there are more, which is
  how Gitea pages; whether `catalog/search` without `limit` returns every entry is unverified from here.
- Whether go-rc2sb writes the tag in `identification.primary.dcs`: for catalog installs the catalog entry is
  the provenance authority, so a burrito without it still installs; a file or peer burrito without it is refused.
- The catalog carries no size, so `bytes` on a catalog release is always undefined and the free-space check
  before writing only applies to peer and file sources; a full disk during a download fails as `pack.no-space`.
- A crash after the swap but before the database write leaves new files under an old row; start does not
  reconcile the two.
- English names come from a table in `src/lib/catalog/languageNames.ts`, because Hermes has no
  `Intl.DisplayNames` (inference from Hermes' documented Intl coverage, not run on a device).

## 2026-09-29 T5 Corpus

Node v22.22.2. Everything below ran in Node through the sim and Vitest; nothing ran on a phone, and nothing
ran against expo-sqlite or expo-file-system.

### Scenarios observed red, then green

| Scenario | First red | Red against the behaviour | Green |
|---|---|---|---|
| `ST-2.passage-with-attached-helps` | Written before `src/lib/corpus` existed; `npm run sim -- all` printed `FAIL ... Cannot read properties of undefined (reading 'describe')` for ST-2 to ST-9 (`sim: 10 scenarios, 2 passed, 8 failed`) | With `attachQuote` returning no spans, `npm run sim -- ST-2` printed `FAIL ... Expected values to be strictly deep-equal: + [] - [ 'your', ...` | `npm run sim -- all`: pass |
| `ST-3.literal-and-simplified-toggle` | Same run | With `availableTexts` returning every reading found, `npm run sim -- ST-3` printed `FAIL ... no toggle when only one reading exists + [ 'literal' ] - []` | pass |
| `ST-4.audio-available-for-passage` | Same run | | pass |
| `ST-5.corpus-counts-per-resource-type` | Same run (`reading 'summary'`) | | pass |
| `ST-6.article-links-resolve` | Same run | | pass |
| `ST-7.original-language-plain-text` | Same run | | pass |
| `ST-8.reference-and-title-search` | Same run | The first implementation matched titles anywhere in a word: `FAIL ... + { id: 'tw/bible/kt/truth' }` for the query `ruth`; title search now matches at word starts only | pass |
| `ST-9.full-text-index-opt-in` | Same run | With the storage estimate factor at 1, `npm run sim -- ST-9` printed `FAIL ... built 13194 within the estimate 9552` | pass |

Each regression was reverted before the green run.

### Checks observed

| Check | Observed |
|---|---|
| Provenance on every content value (red) | With the Questions provenance given the licence `All rights reserved` in `src/lib/corpus/passage.ts`, `npm run checks` printed `FAIL provenance: ...` then `qaa literal RUT 1.questions[0]: provenance names no CC BY-SA 4.0 licence (All rights reserved)` and one line per question |
| Provenance on every content value (green) | `pass provenance: 60 corpus values rendered from every fixture pack, 164 pieces, each with a CC BY-SA 4.0 licence` |

### Decisions taken here, with their evidence

- Full-text search uses SQLite FTS5. `node:sqlite` in Node v22.22.2 created and queried an `fts5` table.
  expo-sqlite 57.0.3 (the package tarball, not a device) compiles `-DSQLITE_ENABLE_FTS5=1` on Android
  (`android/build.gradle`) and iOS (`ios/ExpoSQLite.podspec`) unless `expo.sqlite.enableFTS` is `false`.
- usfm-js is not used: no type declarations and no `@types/usfm-js` (`docs/dependencies.md`).
- The migration is `migrations/0100-corpus.ts`, numbered away from the Packs migrations.

### Changed beyond `src/lib/corpus`

- `src/lib/kernel.ts` gains one line, `corpus: corpusModule`, and `src/lib/domain/failures.ts` gains the code
  `corpus.unreadable`. `sim/kernel.test.ts` now lists the two modules and uses `InvitationShown` (still unowned)
  as its unhandled event, since Corpus now owns `StoryOpened`.
- `scripts/checks/provenance.check.ts` is no longer pending.

### Not verified

- No Corpus path has run on a phone or against expo-sqlite; FTS5 on a device is inferred from the package's
  build flags only.
- Corpus has not yet read a pack that Packs installed. The sim writes fixture burritos to the Files port itself
  (`sim/corpus-fixtures.ts`) and calls `ingest`; the `PackInstalled` and `PackRemoved` wiring is left for the merge.
- Alignment attachment matches each quoted original word by its occurrence, which is exact for single-word
  quotes and an approximation for multi-word quotes in which a word repeats. It has run only on fixture
  alignment, not on a real aligned literal text.
- The parsers have run only on fixture content and on the hand-written cases in the tests, not on a full real release.

## 2026-09-29 T2 domain, ports, memory adapters, journal, kernel, sim skeleton

Node v22.22.2. Everything below ran in Node through the sim and Vitest; nothing ran on a phone.

### Scenarios observed red, then green

| Scenario | First red | Red against the behaviour | Green |
|---|---|---|---|
| `DX-1.journal-bounded-append-only` | Written before any implementation; `vitest run sim` failed to load `./scenario` (nothing existed yet) | With trimming disabled in `src/lib/journal/journal.ts`, `npm run sim -- DX-1` printed `FAIL ... Expected values to be strictly equal: 9 !== 8` on the journal size (the database still trimmed, so each restart reloaded 8 and appended a ninth) | `npm run sim -- all`: pass |
| `DX-3.replay-rebuilds-snapshot` | Same run, same missing modules | With the playback clock removed from `sim/replay.ts`, `npm run sim -- DX-3` printed `FAIL ... Expected values to be strictly deep-equal`: every replayed event was stamped at the world's current time and the days of use collapsed to one | `npm run sim -- all`: pass |

Both regressions were reverted and `npm run verify` returned green: 11 test files, 110 tests; `sim: 2
scenarios, 2 passed, 0 failed`; `trace: 51 Must requirements, 2 proven, 49 unproven` (DX-1 and DX-3).

`npm run replay -- journal.json` on a journal exported from a two-day sim device printed the rebuilt
snapshot and `replay: the rebuilt journal matches the recorded one event for event` (exit 0). A document with
the wrong format printed `is not a journal: not a unfoldingword-journal document of version 1` (exit 1).

### Changed beyond the new files

- `.gitignore` ignores `.claude/`: the untracked agent worktrees under it made `knip` report 184 unused files.
- `knip.config.ts`: scenarios and migrations are entries, since they are loaded by discovery;
  `ignoreExportsUsedInFile` so a type used by its own file's functions is not reported.
- `tsconfig.lib.json` includes `migrations/**`, so migration files are checked with no DOM or Node types.
- `scripts/eslint/boundaries.ts` gains a `migrations` layer (only `import type` from `@lib/ports`), with cases in
  `boundaries.test.ts`; `docs/exceptions.md` records the sim loading migration files by path.

### Not verified

- No platform adapter exists yet, so nothing here ran against expo-sqlite, expo-file-system or a radio. The
  memory Db runs on `node:sqlite`, which prints an experimental warning in Node 22.
- Replay covers `AppOpened` and verbatim events end to end; `redo` handlers for the other events arrive with
  the modules that own them (T4 to T8), under the contract in `docs/replay.md`.
- Telemetry and days of use are folds over the retained journal, so they undercount once the journal has
  dropped events (the default limit is 5000).
## 2026-09-29 T3 burrito validator and fixture burritos

Node v22.22.2. `npm run fixtures` wrote 23 files, 132011 bytes: 20 burrito archives under `sim/fixtures/sb/`,
`catalog.json`, `languages.json` and `routes.json`.

### Checks observed

| Check | Command | Observed |
|---|---|---|
| Content matches the contract (red) | `npm run contract` (exit 1) after a throwaway script rewrote `sim/fixtures/sb/unfoldingWord/qaa_tn/v1.zip` with a zeroed md5 for `ingredients/tn_RUT.tsv` | `FAIL  sb/unfoldingWord/qaa_tn/v1.zip: invalid ingredient-checksum at ingredients/tn_RUT.tsv: ingredient ingredients/tn_RUT.tsv has md5 07b2768a4dd4f74daabfbb37a99cadac, listed as 00000000000000000000000000000000` / `contract: 20 fixture burritos, 1 failed` |
| Fixtures rebuild byte for byte (red) | `npx vitest run sim/fixtures` with the same corrupted archive | `× rebuild to exactly the checked-in bytes, with nothing stale left on disk` and `× serve every release through a route, and every route resolves to a valid burrito` |
| Content matches the contract (green) | `npm run fixtures`, then `npm run contract` | 20 `ok` lines, one per burrito with its row; `contract: 20 fixture burritos, 0 failed` |
| Deterministic across time zones | `TZ=Pacific/Kiritimati` and `TZ=America/Los_Angeles npx vitest run sim/fixtures` | `Tests  5 passed (5)` both times |

The throwaway script was deleted and the archive regenerated before the green run.

### Not verified

- The live half of `npm run contract` has never reached `git.door43.org`: from this environment the request is
  refused (`live: skipped, offline (HTTP 403 ...)`). The first online run (CI) is the first comparison of the
  pinned rows, the provenance fields and the story-helps rule against real `go-rc2sb` output, and it fails verify
  if they disagree.
- The fixture catalog, language list and route shapes are reconstructed from knowledge of the DCS API, not
  captured from it.
- The fixture JPEG (8x8 grey baseline) and MP3 (silent MPEG-1 Layer III frames) bytes were built by hand and never
  decoded by an image or audio decoder; no decoder is available here.
- The provisional flavors (`docs/proposals/2026-09-29-provisional-flavors.md`) await human approval.
## 2026-09-29 T9a theme, fonts and glass primitives

`src/shared/theme` mirrors every custom property in `design-system/tokens/*.css` by its CSS name
(`tokens.ts`: 193 `:root` tokens, 55 `[data-theme="dark"]` overrides, 3 `prefers-reduced-motion` overrides,
6 keyframes), and `createTheme({ scheme, reducedBlur, reducedMotion })` resolves them into React Native values
under camel-cased names (`--glass-fill-2` is `theme.color.glassFill2`, `--shadow-card` is
`theme.shadow.shadowCard`). `src/shared/fonts` mirrors the 18 `@font-face` rules. `src/shared/glass` holds the
ten primitives. Deviations from the `.d.ts` props and the non-token values copied from the reference `.jsx`
are in `docs/exceptions.md`.

`npm ci` failed at `f7dddbb` with ERESOLVE: nothing pinned `react-dom`, npm resolved 19.3.0, and that wants
react ^19.3.0 against the pinned 19.2.3. Pinning `react-dom` 19.2.3 (the SDK 57 bundled version) fixed it;
`rm -rf node_modules && npm ci` then completed.

### Checks observed red once

| Check | Command | Throwaway | Red output (excerpt) |
|---|---|---|---|
| Tokens agree | `npm run checks` (exit 1) | In `src/shared/theme/tokens.ts`: `--glass-fill-2` changed to `.5`, `--blur-heavy` deleted, `--r-throwaway` added; in `src/shared/fonts/faces.ts`: Inter Regular weight `450` | `FAIL tokens` / `:root: missing --blur-heavy` / `:root: extra --r-throwaway, not in design-system/tokens` / `:root: --glass-fill-2: tokens say 'rgba(255,255,255,.46)', theme says 'rgba(255,255,255,.5)'` / `@font-face: missing Inter \| Inter-Regular.ttf \| 400 ...` / `@font-face: extra Inter \| Inter-Regular.ttf \| 450 ...` |

Both files were restored and the check passed: `pass tokens: 193 tokens, 55 dark overrides, 3 reduced-motion
overrides, 6 keyframes and 18 font faces agree`. The face key format was tidied after the red run. The check
also fails when a face names a file missing from `design-system/assets/fonts`.

### What the tests cover

In Node (`vitest`): every token resolves in both schemes with no `var()` left; every token has a category and
a derived value under its camel-cased name; dark re-points only the aliases; reduced-blur mode zeroes every
blur step and leaves every other value equal; reduced motion shortens `--dur-base`, `--dur-slow` and
`--dur-morph`; px, em, ms, cubic-bezier, border, shadow and font shorthand conversions; text roles pick the
shipped face (`--type-hero` is `InterDisplay-Medium` 28/32.48, -0.56 letter spacing); Noto faces for Arabic,
Urdu and Bengali; keyframe parsing and timelines; the DotRing and Filament geometry against the reference
formulas; shadow splitting into outer and inset layers. The primitives themselves are type-checked, not
rendered.

### Not verified

- Nothing was rendered. No primitive has been seen on a phone, a simulator or react-native-web, in light,
  dark or reduced-blur mode, at 360 px, at maximum dynamic type or in right-to-left. T10 renders them.
- React Native 0.86 accepts `boxShadow` strings (outset and inset) and `experimental_backgroundImage` linear
  and radial gradients by its type definitions and its style parsers (read in `node_modules`); the token
  strings were not run through those parsers.
- Blur: `expo-blur` takes an intensity from 0 to 100, not a radius. The ladder maps linearly onto
  `--blur-heavy` (8, 16, 24, 40, 64 px give 13, 25, 38, 63, 100). The `systemUltraThinMaterial` tints are the
  least tinted iOS materials but still tint. `saturate(160%)` has no React Native equivalent and is dropped.
  On Android the blur samples only the AuroraField backdrop (`BlurTargetView`), and only on Android 12 and
  later; older Android renders the flat fill, which is the reduced-blur look. None of this was seen.
- The aurora's `filter: blur(28px)` in the reference `AuroraField.jsx` is not applied; the radial gradients
  already fade to zero. Not compared side by side.
- Fonts: `useThemeFonts()` loads each face under its file name. Whether Metro resolves the
  `@design-system/assets/fonts/*` alias for `.ttf` assets, and whether `fontWeight` selects weights inside the
  variable Nunito Sans and Noto files on iOS and Android, is unverified.
- `StatusBar` needs a `SafeAreaProvider` above it; the app layout (T10) provides it.

## 2026-09-29 T1 toolchain and checks

Node v22.22.2, npm 10.9.7, Expo SDK 57.0.26 (current `latest` on npm). `npx expo install --check` could not
reach the Expo API from this environment; with `EXPO_OFFLINE=1` it reported "Dependencies are up to date"
against the SDK's bundled module list, and warned that offline validation is unreliable.

### Checks observed red once

Each was provoked with a throwaway file, observed failing with a non-zero exit, then the file was removed and
`npm run verify` returned green.

| Check | Command | Throwaway | Red output (excerpt) |
|---|---|---|---|
| Imports go down the tower (alias) | `npx eslint src sim` | `src/lib/throwaway-alias.ts` importing `@features/home/service` | `'@features/home/service' import is restricted from being used by a pattern. src/lib imports nothing above it in the tower (AGENTS.md rule 2)  @typescript-eslint/no-restricted-imports` |
| Imports go down the tower (package) | `npx eslint src sim` | `src/lib/throwaway-rn.ts` importing `react-native` | `'react-native' import is restricted from being used by a pattern. React, React Native and Expo stay out of this layer (AGENTS.md rule 2)` |
| Imports go down the tower (relative path) | `npx eslint src sim` | `src/features/home/throwaway-relative.ts` importing `../study/service` | `'../study/service' leaves src/features/home. Import across units by alias (@lib, @features, @shared, @platform, @sim) so the boundaries in AGENTS.md rule 2 apply  uw/relative-imports-stay-in-unit` |
| lib is pure (globals) | `npx eslint src sim` | `src/lib/throwaway-globals.ts` using `Date.now()` and `Math.random()` | `Unexpected use of 'Date'. src/lib reaches this through the Clock port (AGENTS.md rule 2)  no-restricted-globals`; `'Math.random' is restricted from being used. src/lib reaches this through the Ids port  no-restricted-properties` |
| lib is pure (no DOM, no Node types) | `npm run typecheck` (exit 1) | `src/lib/throwaway-dom.ts` reading `document.title` and `process.argv` | `typecheck tsconfig.lib.json: FAIL` / `error TS2584: Cannot find name 'document'` / `error TS2591: Cannot find name 'process'` |
| No code comments | `npx eslint src sim` | `sim/throwaway-comment.ts` with a line comment | `1:1  error  Code carries no comments (AGENTS.md section 10). Move what this says into a name, a type, a test or docs/  uw/no-comments` |
| No `any` | `npx eslint src sim` | `src/shared/throwaway-any.ts` | `1:22  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any` |
| Files under 1000 lines | `npx eslint src sim` | `src/shared/throwaway-long.ts`, 1000 lines | `1000:1  error  File has too many lines (1000). Maximum allowed is 999  max-lines` |
| Format | `npm run format:check` (exit 1) | `scripts/throwaway-format.ts` | `[warn] scripts/throwaway-format.ts` / `[warn] Code style issues found in the above file.` |
| Nothing unused | `npx knip` (exit 1) | `src/shared/throwaway-orphan.ts`; an unused export in `scripts/checks/throwaway-helper.ts` | `Unused files (1) src/shared/throwaway-orphan.ts` / `Unused exports (1) unusedExport  scripts/checks/throwaway-helper.ts:2:14` |
| Custom check runner | `npm run checks` (exit 1) | `scripts/checks/throwaway.check.ts` returning a failure | `FAIL     throwaway: a check that always fails` / `6 checks, 5 pending, some failed` |
| Every Must requirement is proven | `npm run trace -- --enforce` (exit 1) | none; nothing is proven yet | `trace: 51 Must requirements, 0 proven, 51 unproven` |
| Sim refuses to pretend | `npm run sim -- all` (exit 1) | `sim/scenarios/DX-1.throwaway.ts` | `sim: scenarios exist but the scenario runner is pending (T2); nothing was run` |

The same boundaries are held by `scripts/eslint/boundaries.test.ts`, which lints snippets through the real
config: every rule-2 layer refusing an alias and a relative path, the allowed imports passing, the lib globals,
the no-comments rule (including `/* eslint-disable */`, which `noInlineConfig` makes powerless), `any` and
`max-lines`.

### Checks still pending

These report `pending` and pass until the code they check exists.

| Check | Where | Awaiting |
|---|---|---|
| One writer per durable value (`owns`) | `scripts/checks/owns.check.ts` | T4 kernel tables and pack directories, T8 feature `store.ts` |
| Tokens agree | `scripts/checks/tokens.check.ts` | T9 `src/shared/theme` |
| Strings live in one table | `scripts/checks/strings.check.ts` | T7 Strings module, T8 feature `strings.ts` |
| Provenance on every content value | `scripts/checks/provenance.check.ts` | T3 fixtures, T5 Corpus |
| No network except allowlisted hosts (dependency scan) | `scripts/checks/network.check.ts` | T9 `src/platform/http.ts` |
| Every Must requirement is proven | `scripts/trace/cli.ts` reports; `--enforce` fails | T8 adds `--enforce` to the `trace` script |
| Content matches the contract | `scripts/contract.ts` | T3 validator and fixture burritos |
| Scenarios and replay | `sim/cli.ts` | T2 kernel, journal and scenario runner |
| Typecheck of `tsconfig.json` and `tsconfig.lib.json` | `scripts/typecheck.ts` reports "pending, no source files yet" | the first file under `src/` |

### Not verified

- Nothing ran on a phone or through Metro; no `app/` route or `app.config` exists yet.
- The GitHub Actions workflow was written, not run.
- `npm audit` reports 13 moderate advisories, all transitive through Expo's CLI and config tooling (`uuid`,
  `decode-uri-component`, `query-string`, `xcode`). Left as they are; the fix requires leaving SDK 57's pins.
