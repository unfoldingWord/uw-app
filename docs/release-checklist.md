# Release checklist

The first public release ships when every criterion in PRD section 13 is true. This page maps each one to
its evidence: what the sim already proves (scenario ids under `sim/scenarios/`), what only a phone can show,
and what is blocked and on whom. Status as of 2026-09-30 (the v1.0.0 stack, PRs #57 to #60, and the v1.1.0 checks of issues #23, #31, #32, #33 and #65). A phone run counts only once it is recorded in
`docs/progress_tracker.md`.

Legend: **proven** means a scenario or check ran green in `npm run verify`; **device** means it needs a
recorded run on a phone; **blocked** names the missing input and its owner.

| # | Criterion | Proven in the sim or by a check | Needs a device run | Blocked, and on whom |
|---|---|---|---|---|
| 1 | All 16 locale languages appear with what is in production; at least eight offer the full core set offline | LA-1 (list with autonym, English name, count, Offline badge), LA-2 (one pack holds every text resource), LA-5, LA-6, LA-7, ON-2; `npm run contract` validates every fixture burrito | Download the eight full-core languages of PRD 8.6 on a phone, go offline, open each resource type | The agents' sandbox cannot reach git.door43.org (HTTP 403), so the live data is read in CI: the contract's live step (run 36659247745 on PR #57) paged 322 production entries and validated 17 live releases, and installs the default English and Indonesian packs from live DCS; no phone has installed one. Burmese and Dutch have nothing tagged: content teams (PRD 8.6) |
| 2 | Formation end to end with five movements in English and Indonesian, fallback elsewhere | FO-1 to FO-6 (FO-2 and FO-5 on provisional fixture flavors, `docs/proposals/2026-09-29-provisional-flavors.md`) | Run a session in English and Indonesian from a real pack | DCS does not yet generate a burrito archive for the five-movement formation repository (reported as an HTTP 500 on the archive request; not observed from this environment): DCS team (PRD 15). The provisional flavor names must then be replaced by the pinned ones |
| 3 | Transfer with resource selection, no internet, iOS to Android and back; Android sends the app | SH-1 and SH-2 on the memory Transport bus, SH-3 (import from a file: the kernel path, the Languages service over the memory Picker with a cancelled pick, a failed pick and an invalid archive, and a file another app opened; the `permissions` check proves the `.zip` registration on both platforms), SH-5 | Every transfer part: the radio is built (`react-native-tcp-socket` and `modules/uw-radio/`, ADR 0013) but has not run on a phone. The device CI (`.github/workflows/device.yml`) compiles the native code on every pull request; no run of it is recorded in `docs/progress_tracker.md` yet. Import on a phone: pick a `.zip` in Languages, open one from Files (iOS) and from a file manager and a chat app (Android), each online and offline | The two-phone spike of `docs/proposals/2026-09-29-transport-radio.md` (approved in issue #2): 60 MB both ways in under two minutes on a 2 GB Android 10 or 11 phone and an iPhone, no location prompt, recorded in `docs/progress_tracker.md`. The `permissions` check already admits iOS local network with the one Bonjour service and blocks every Android permission the radio does not need |
| 4 | Every screen works with no connection after the initial download | Offline cases in LA-1, HO-5, ST-4, FO-5, PA-1, PA-6 and SH-3, and in `sim/adapters/adapters.test.ts`, `sim/catalog.test.ts` and `sim/packs.test.ts` | Airplane mode on each screen after a download (the render harness, ADR 0008, covers layout, not the radios) | None beyond criterion 1's real download |
| 5 | Listed on both stores as "unfoldingWord", signed Android package on the GitHub release | `app.config.ts` names the app `unfoldingWord`; the `permissions` check proves the app manifest (`expo config --type introspect`) and Info.plist carry only admitted permissions, every dangerous permission not admitted is blocked, every permission a library `AndroidManifest.xml` under `node_modules` or `modules/` would merge in is admitted or blocked, `allowBackup` false, no usage descriptions, no background modes, no entitlements. Maven dependencies outside `node_modules` are covered by the device CI's Android job, which diffs `aapt2 dump permissions` of the built APK against the admitted list (`scripts/apk-permissions.ts`, unit-tested on sample output; no CI run of it is recorded yet) | An EAS preview build installed from the GitHub release on a phone; a TestFlight build | Store name availability on both stores: Product (PRD 15). iOS: the app replaces the existing App Store record "unfoldingWord" (id 925570688, unfoldingWord seller), so `app.config.ts` uses its bundle identifier `com.unfoldingword.iosapp` (Apple never changes it on an existing record), and the `permissions` check refuses any other (issue #45). Android: the package stays `org.unfoldingword.app` until the DRI for the existing Play listing supplies its package name, the upload keystore or confirmation that Play App Signing holds the key, and who may run the upload; only then can `android.package` change to the old package (issue #45). `EXPO_TOKEN` secret and `eas init` (writes the EAS project id, which `app.config.ts` must then carry as `extra.eas.projectId`): an unfoldingWord Expo account owner. App Store submission: the iCloud backup exclusion (`docs/proposals/2026-09-29-backup-exclusion.md`, approved in issue #4) is built in `modules/backup-exclusion` but unverified: a recorded iPhone run must show the Settings, iCloud, Manage Storage entry near empty after first start and the flag reading true on the device root and the SQLite directory; that run's change removes `privacy.backup` from the privacy screen. Signing: see the note below |
| 6 | UI in English plus every locale with complete strings; RTL verified for Arabic, Urdu and Farsi | `strings` check: every key in all 16 locales, placeholders and plural forms agree; `app.config.ts` registers the 16 locales (iOS `CFBundleLocalizations`, Android `localeConfig`) with RTL support; the layout direction follows the app locale, not the phone's language (`needsDirectionChange` in `src/lib/strings/strings.test.ts`, SE-1; the root layout sets `I18nManager` and reloads); the render harness shows Settings in Arabic right to left, Urdu in Nastaliq and Hindi in Devanagari (`npm run shots`, M10 and U1 entries). The device CI builds with the drafted locales offered and has an `rtl.yaml` flow that switches to Arabic, tagged optional until it runs green twice (`docs/proposals/2026-09-30-ci-drafts-gate.md`); a release keeps the `reviewed` gate, which `npm run bundle` proves | RTL layout and mirrored icons in ar, ur and fa on both platforms; switching the app language to and from Arabic restarts once into the right direction; an English app on an Arabic phone lays out left to right | Native review of every AI-drafted locale, `docs/strings-review.md`: content or localization reviewers |
| 7 | Screen-reader labels on every control, dynamic type, contrast AA in both themes | SE-2 by the type-level test that refuses an unlabelled interactive primitive (`src/shared/glass/names.test.ts`, PRD DX-4); the render harness's `large-text` mode (text zoomed 2x, a proxy for the Android maximum) finds no text box escaping its parent; across every mode 173 targets are under 44 px counting hit slop, mostly Study chips and inline word links (2026-09-30 D and U1 entries). The device CI has `large-text.yaml` (Android `font_scale` 2.0, iOS the largest accessibility size) and `reduced-blur.yaml`, not yet run | VoiceOver and TalkBack pass per screen; largest text size; contrast measured on glass in light and dark | None |
| 8 | Analytics exactly as PRD section 9, verified by inspecting outbound traffic | Telemetry folds over the journal (DX-1, DX-3); `telemetry.leaving()` is the PRD 9 fold list and nothing else, and the privacy screen lists exactly those folds (SE-1, `src/lib/telemetry/folds.test.ts`); the privacy copy says the app counts on the phone and sends nothing until a later release turns sending on; `network` check: no runtime dependency is a known network client, no production package is a reporting SDK, every production package whose code can open a connection (`fetch(`, `XMLHttpRequest`, `WebSocket`, Node, JVM and Apple sockets) is admitted by name with a reason, 56 of 529 today, and the Http port admits only `git.door43.org`, `cdn.door43.org` and `unfoldingword.org`; OTA updates are off (`updates.enabled: false`) | A proxy capture of a phone session showing only those hosts | The sender is built (issue #52, `docs/proposals/2026-09-30-telemetry-sender.md`; SE-1.privacy-counts-leave-as-leaving) and off: no endpoint is chosen, so nothing leaves the phone. To turn it on, Product chooses the unfoldingWord-hosted endpoint and someone builds its receiver (a Cloudflare Worker is the organization's pattern; not in this repository); then one line sets `telemetryEndpoint` in `src/lib/network.ts`, which adds its host to the allowlist, the privacy manifest entry (Product Interaction, not linked, not tracking) and the privacy screen's sending copy together. The proxy capture must then show one `POST` a day to that host with a body equal to `telemetry.leaving()` on a fresh phone: Product |
| 9 | `npm run verify` green, every Must has a scenario (DX-4), a real phone's journal replays to the same snapshot (DX-3) | verify green (see the newest entry in `docs/progress_tracker.md` that records it, 2026-09-30 D2 for the v1.1.0 checks); `trace`: 51 Must requirements, 50 with a scenario, 1 (SE-2) proven by a test on the documented list; DX-3 replays a sim journal | Export a journal from a phone through Share, then `npm run replay -- <journal.json>` | None beyond having a phone build |

## Also needed before submission

- **English carried in the app (ON-5, ADR 0015).** Every native build runs `npm run bundled:fetch`, which needs
  git.door43.org and cdn.door43.org from the build machine (EAS, GitHub Actions) and fails the build when the
  lock does not verify. It carries each archive as a Brotli file the phone decompresses (decision 108): the
  Kotlin and Swift that do so were first compiled by the device CI, and its `english-ready-offline` flow must
  show the Licence page naming the app, not the catalog, as the source on both platforms before this counts.
  The story pictures are carried as WebP (decision 109): the same flow's last screenshot must show story 1
  with its picture on both platforms, and someone should look at a few pictures on a phone beside the JPEG
  originals before a release, since quality 50 softens fine line work (lowest PSNR against the JPEG 28 dB, mean
  32 dB). Before a release, refresh the lock if the weekly `bundled` job reports newer English
  releases (`npm run bundled:lock`, then a pull request), and check a release APK's `native-code` line shows only
  `arm64-v8a` and `armeabi-v7a` (decision 106). A phone must show English and the stories with pictures after a
  first launch in airplane mode before this counts as proven.

- **A minified and compressed Android build (decision 107).** Every Android release build runs R8, and the
  sideloaded APK (`preview`, `apk`) compresses its native libraries and its JavaScript bundle. Before the first
  release built this way counts as proven: the device CI's Android job is green on the change and its APK report
  shows the native libraries and the bundle compressed and no `org/bouncycastle/pqc/` entry; the release APK's
  size is recorded in `docs/progress_tracker.md` beside the 147.2 MB of v0.0.4; and a phone with that APK shows
  English after a first launch in airplane mode, completes a transfer both ways (the TCP socket and mDNS path,
  which the emulator flows cannot reach), plays audio, shares, and imports a burrito from a file. A crash on any
  of these that the unminified build does not show is a missing R8 keep rule, added through
  `extraProguardRules` in `app.config.ts` with its reason.

- **Transfers per platform pair (decided, issue #30).** PRD 14's measure is "transfers completed" only, the
  count PRD 9 already lists. The `transfersByPlatformPair` fold is removed, so no count by platform pair is kept
  on the phone or leaves in the diagnostics file; SH-1 proves iOS to Android and back from the
  `TransferCompleted` events' `from` and `to`. Adding a split later means PRD 9, PRD 14, the privacy screen and a
  fold together.

- **Impact story comms review.** The shipped story and the feed follow the brand security guideline; the
  communications team signs off the copy and sets up the feed (PRD 15, `docs/impact-stories.md`). The app
  fetches the feed from Home and About when online, once per launch and once per new-day resume (PA-6), so the feed URL
  `https://unfoldingword.org/app/impact-stories.json` must exist before release or every open journals a
  failed refresh (harmless, shown nowhere).
- **Short link domain** for the "get the app" link in share-out (SH-4): Product (PRD 15 and 17).
- **Audio as release assets.** DCS does not yet carry audio in burritos (PRD 15); ST-4 and LA-4 run on a
  provisional fixture flavor.
- **No phone migration on Android 12 and later** (issue #5). `android:allowBackup="false"` stops cloud backup
  only; device-to-device migration also needs data extraction rules. The config plugin
  `plugins/data-extraction-rules` sets `android:dataExtractionRules` and writes
  `res/xml/data_extraction_rules.xml`, which excludes every domain from `cloud-backup` and `device-transfer`;
  the `permissions` check asserts both, and an `expo prebuild --platform android` on 2026-09-30 wrote them
  (the file matched the plugin's copy). Still needed: a recorded run on an Android 12 or later phone showing
  the app absent from a device-to-device transfer, in `docs/progress_tracker.md`.
- **Opening a burrito file from another app** (SH-3 on a phone). Wired in I1 but not run on a phone: the
  Languages modal has "Import from a file" (the Picker port over `expo-document-picker`), `app.config.ts`
  registers `CFBundleDocumentTypes` for `public.zip-archive` and an Android `VIEW` intent filter for
  `application/zip` and `application/octet-stream` over `content`, and `app/+native-intent.ts` sends a handed
  `file://` or `content://` URL to the Languages modal, which asks before installing. Android `SEND` (sharing a
  file to the app) is not registered: React Native's `Linking` does not read `EXTRA_STREAM`, and a native module
  outside Expo needs its own proposal. A file opened before onboarding is finished is dropped, because the
  Languages modal is behind the onboarding guard. Proposal: `docs/proposals/2026-09-29-file-import.md`.

## Visual evidence

`docs/shots/` holds the render harness's contact sheets (light, dark, reduced blur, right to left, Urdu, Hindi
and large text) and its `report.json`, so a reviewer sees every screen without rebuilding. They are refreshed
on each release: run `npm run shots`, then `npm run shots:publish`, which downscales each sheet to 760 px wide,
fails on one over 1.5 MB, and copies the report with repository-relative paths; commit the result with the
release. `.github/workflows/shots.yml` runs the same harness on every pull request and uploads every
screenshot as the `shots` artifact. A contact sheet is the web render of the real screens over the sim's
memory adapters (ADR 0008), not a phone run.

## Signing note

The preview profile's APK is signed with the EAS-managed key for `org.unfoldingword.app`, the placeholder Android package until the DRI names the existing Play listing's package (row 5). The Play Store build
is re-signed by Google Play app signing with a different key unless the upload key is registered as the app
signing key. Android refuses to update an app signed with one key by a package signed with another, so a
leader who sideloaded the GitHub APK (or received it phone to phone, SH-2) could not update it from Play, and
the reverse. Product and whoever holds the Play account decide which key signs both before the first release.
