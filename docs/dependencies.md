# Dependencies

One line per direct dependency: what it replaces (AGENTS.md section 6). The PR description is built from this
list. Versions live in `package.json`; the lock file is committed.

## Runtime

| Package | Version | Replaces |
|---|---|---|
| expo | ~57.0.26 | A hand-built React Native toolchain, native project maintenance and build tooling (SDK 57, current stable on 2026-09-29) |
| react | 19.2.3 | Nothing; the view layer React Native requires, pinned to the version Expo SDK 57 bundles |
| react-native | 0.86.3 | Separate Swift and Kotlin apps; pinned to the version Expo SDK 57 bundles |
| expo-router | ~57.0.24 | A hand-written navigation registry; file-based routes under `app/` |
| expo-constants | ~57.0.20 | Reading app configuration by hand; a required peer of expo-router |
| expo-linking | ~57.0.11 | Hand-parsed deep links; a required peer of expo-router |
| react-native-screens | ~4.26.0 | JavaScript-only screen containers; a required peer of expo-router |
| react-native-safe-area-context | ~5.7.0 | Hand-measured notch and inset padding; a required peer of expo-router |
| fflate | ^0.8.3 | A hand-written zip reader and writer for burrito archives in `src/lib/burrito`; pure JavaScript, typed, runs on Hermes and in Node |
| @noble/hashes | ^2.4.0 | A hand-written MD5 for burrito ingredient checksums (`legacy.js`); pure TypeScript, audited, no native code |
| react-dom | 19.2.3 | Nothing; pins the React DOM peer to the version Expo SDK 57 bundles. Without it npm resolved react-dom 19.3.0, which wants react ^19.3.0, and `npm ci` failed with ERESOLVE |
| expo-blur | ~57.0.3 | Hand-written native blur views; the backdrop blur under every glass surface (UIVisualEffectView on iOS, BlurView on Android 12 and later) |
| expo-font | ~57.0.4 | Hand-registered native font files; loads the bundled Inter, Nunito Sans, PT Serif and Noto faces at start-up |
| expo-haptics | ~57.0.3 | Native vibration code; the light impact on press |
| react-native-svg | 15.15.4 | Hand-drawn views for DotRing and Filament; also the renderer lucide-react-native draws with |
| lucide-react-native | ^1.48.0 | The Lucide path data inlined in `design-system/components/icons/Icon.jsx`; the same outlines as components, ISC licence |
| marked | ^18.0.14 | A hand-written Markdown parser for Words, Academy, notes and movements in `src/lib/corpus`; only its lexer is used, and Corpus maps the tokens to its own typed blocks, so no HTML is produced. MIT, typed, no dependencies, pure JavaScript for Node and Hermes |
| yaml | ^2.9.1 | A hand-written YAML reader for Academy `config.yaml` and `toc.yaml` in `src/lib/corpus`. ISC, typed, no dependencies, pure JavaScript |
| expo-file-system | ~57.0.7 | Hand-written native file access; the Files platform adapter (`File`, `Directory`, `FileHandle` for ranges, copy from a system `file://` or `content://` URI) |
| expo-sqlite | ~57.0.3 | A hand-bound SQLite; the Db platform adapter (FTS5 compiled in by default) and, through `expo-sqlite/kv-store`, the Kv adapter, so preferences need no second native module such as MMKV |
| expo-crypto | ~57.0.3 | A hand-written random UUID; Hermes has no `crypto.randomUUID`, so the Ids adapter uses `randomUUID()` from the platform's secure random source |
| expo-network | ~57.0.2 | Hand-written reachability checks; the Http adapter's offline signal (`getNetworkStateAsync`). It makes no network calls of its own; the adapter never calls its IP address function |
| expo-asset | ~57.0.18 | Nothing new; a required peer of expo-audio that npm installed only transitively, so expo-doctor flagged it. Pinned to the version Expo SDK 57 bundles (`npx expo install expo-asset` with `EXPO_OFFLINE=1`); its config plugin is not listed in `plugins`. The Bundled port's platform adapter (`src/platform/bundled.ts`) uses `Asset.fromModule(...).downloadAsync()` to open the archives the app carries as Metro assets (ADR 0015) |
| expo-audio | ~57.0.5 | A hand-written player; the Audio adapter streams an allowlisted URL or plays a downloaded file |
| expo-sharing | ~57.0.22 | A hand-written Android share intent for files; the ShareSheet adapter shares an audio file on Android (text and iOS files go through React Native's `Share`) |
| expo-clipboard | ~57.0.2 | Nothing; adds copying to the clipboard. The Clipboard adapter writes plain text with `setStringAsync`; MIT, no network, and no Android permission (its manifest adds only a non-exported file provider) |
| expo-document-picker | ~57.0.3 | A hand-written system document picker; the Picker adapter opens the system picker for a burrito `.zip` (SH-3) and copies it into the cache for the Files port to adopt. MIT, typed, no permission; its config plugin only adds iCloud entitlements when `ios.usesIcloudStorage` is set, which it is not, so it is not listed in `plugins` |
| expo-localization | ~57.0.2 | Reading the device locale by hand; the Locale adapter's tag, region, time zone and direction |
| expo-splash-screen | ~57.0.9 | A hand-written launch storyboard and Android 12 splash theme; the logo mark on paper (night in dark mode) until the kernel has started or failed, so the root layout never shows a blank frame |
| expo-system-ui | ~57.0.4 | Setting the Android root view background and night mode by hand; required for `userInterfaceStyle: automatic` to follow the system theme on Android |
| react-native-tcp-socket | ^6.4.3 | A hand-written TCP socket module; the Transport platform adapter (`src/platform/transport.ts`, the only importer, checked by `npm run checks`) listens on an ephemeral port and connects to a peer on the shared local network (SH-1, proposal `docs/proposals/2026-09-29-transport-radio.md`). MIT, typed, autolinked, no config plugin and no manifest entry of its own; last release 6.4.3 on 2026-09-10. It opens sockets on purpose, only to a phone the leader chose, never to the internet |
| uqr | ^0.1.3 | A hand-written QR encoder; the transfer screen draws the sender's address and code as a QR code (`src/features/transfer/fallback.ts`) that the other phone's system camera opens as an `unfoldingword://transfer` link, so no camera permission is asked. MIT, TypeScript, no dependencies, pure JavaScript for Hermes and Node; last release 2026-04 |
| expo-build-properties | ~57.0.24 | A hand-written config plugin under `plugins/` for Gradle properties; Expo's own config plugin, listed in `plugins`, turns on R8 for Android release builds, leaves out the Bouncy Castle tables nothing loads, and compresses the native libraries and the JavaScript bundle of a sideloaded APK (decision 107, `docs/proposals/2026-12-08-smaller-apk-build-settings.md`). MIT, typed, no native code and no network; it runs only at prebuild |

## Development

| Package | Version | Replaces |
|---|---|---|
| typescript | ~6.0.3 | Untyped JavaScript; the version the Expo SDK 57 template pins (typescript-eslint supports below 6.1) |
| @types/react | ~19.2.2 | Hand-written React type declarations |
| @types/node | ^22.20.4 | Hand-written Node declarations for `sim/` and `scripts/` (Node 22 is the CI runtime) |
| eslint | ^10.11.0 | Import boundaries, lib purity and the no-comments rule checked by review instead of by the build |
| @eslint/js | ^10.0.1 | Hand-picking ESLint's recommended core rules |
| typescript-eslint | ^8.71.0 | A separate TypeScript parser and rule set; also supplies `no-restricted-imports` with type-only allowances |
| prettier | ^3.9.9 | Formatting by review |
| vitest | ^5.0.2 | Jest; runs tests and scenarios in plain Node with ES modules and TypeScript |
| knip | ^6.38.0 | Hand audits for unused files, exports, types and dependencies |
| tsx | ^4.23.15 | A compile step before running `sim/` and `scripts/` in Node; resolves the tsconfig path aliases |
| react-native-web | ^0.21.3 | A hand-written DOM renderer for the QA render harness (`npm run shots`); dev only, never in the iOS or Android bundle (the bundle check refuses it) |
| @expo/metro-runtime | ~57.0.16 | Nothing; what `expo export --platform web` needs for the QA render harness, the version SDK 57 names |
| sql.js | ^1.14.2 | A hand-written SQL engine for the memory Db adapter in the browser; the QA render harness loads the WebAssembly build in place of `node:sqlite` (MIT, no network). It has no FTS5, so the full-text index cannot be opened in the harness |
| @types/sql.js | ^1.4.11 | Hand-written declarations for sql.js |
| playwright-core | 1.56.1 | Screenshots by hand; drives the Chromium already installed at `/opt/pw-browsers` (pinned to the build that browser ships with) for `npm run shots`. Apache-2.0, downloads nothing on its own |
| sharp | ^0.35.6 | Nothing; there was no picture encoder. `npm run bundled:fetch` and `npm run bundled:lock` re-encode the story pictures a build carries as WebP with it (`scripts/bundled/pictures.ts`, PRD decision 109). Apache-2.0, typed, prebuilt libvips and libwebp for Linux and macOS as optional packages, no network of its own; build machines only, never in the app. Installing it moved the hoisted `semver` from 7.8.5 to 7.8.6 |

## Native, outside npm

| Artifact | Version | Replaces |
|---|---|---|
| org.brotli:dec (Maven Central) | 0.1.2 | A hand-written Brotli decoder in Kotlin; `modules/uw-archive` streams a carried `.br` file through `BrotliInputStream` into the zip the Files port adopts (PRD decision 108). MIT, pure Java, 98 KB, no network. Published in 2017 and not since, so it is an exception to the maintained test (`docs/exceptions.md`, 2026-12-08). iOS needs nothing: the Compression framework decodes Brotli from iOS 15 |

## Evaluated and not taken

| Package | Considered for | Why not |
|---|---|---|
| usfm-js 3.5.0 (unfoldingWord) | USFM with alignment in `src/lib/corpus` | none: usfm-js rejected because it ships no type declarations and there is no `@types/usfm-js` (AGENTS.md section 6 asks for typed packages); it is ISC and was released on 2026-05-23, so it is otherwise eligible. `src/lib/corpus/usfm.ts` is a minimal reader of what the app shows: books, chapters, verses, words and their `\zaln` alignment |
| tsv-groupdata-parser 1.1.1 (unfoldingWord) | Notes, Word Links and Questions TSV | none: tsv-groupdata-parser rejected because it turns Translation Notes TSVs into translationCore group indexes and group data, not the verse helps the app shows, and ships no type declarations. `src/lib/corpus/tsv.ts` splits the table by its header names |
| make-plural 8.1.0 | CLDR plural rules for Strings in `src/lib/strings` | none: make-plural rejected because every current release (7.x and 8.x) is licensed Unicode-DFS-2016, which is permissive but not one of the licences AGENTS.md section 6 names. The sixteen locales need six rule shapes, so `src/lib/strings/plural.ts` holds them as data, and `scripts/checks/plural.test.ts` checks every one against the ICU in Node over 2,400 integers, round millions and decimals. Hermes may lack `Intl.PluralRules`, so the table also keeps the phone and the sim in agreement |
| @formatjs/intl-pluralrules 6.3.15, @formatjs/intl-locale 5.3.12, @formatjs/intl-getcanonicallocales 3.2.12 | A plural rules polyfill for Hermes, loaded first in `app/_layout.tsx` | taken in T8, removed in the F2 merge (M8): Strings selects plural forms from `src/lib/strings/plural.ts` held as data, and nothing outside `src/lib` calls `Intl.PluralRules` (grepped). `Intl.NumberFormat` and `Intl.DateTimeFormat` in the feature strings and Home are not polyfilled |
