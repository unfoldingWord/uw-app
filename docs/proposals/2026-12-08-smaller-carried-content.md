# Smaller carried content: text compressed once, pictures as WebP

Status: approved by the requirements owner in chat on 2026-12-08. Shown both parts and their sizes, he answered
"Let's do it all" and, for the pictures, "go with the smallest option". The smallest option that works on every
phone the app supports is WebP at quality 50: AVIF is smaller still, but Android before 12 cannot decode it and
the app supports those phones. Recorded as PRD decisions 108 (text) and 109 (pictures), numbered after the build
settings change that is in flight; a dated note on ADR 0015 records the change to what a build carries. No
content is removed.

## Problem

The v0.0.4 APK is 147.2 MB and 73.6 MB of it is the English content it carries (ON-5, ADR 0015): 13 Door43
burrito archives (35.7 MB) and the Image Pack (37.8 MB). Every leader downloads those bytes with the app, or
receives them phone to phone, whether or not they read English.

- The text archives are zip files Door43 deflates one entry at a time, 35.7 MB for 240 MB of text. Deflate sees
  32 KB of history and never sees across entries, and this content repeats across books: aligned USFM, notes
  that quote the same support references, the Words articles embedded in two archives.
- The Image Pack is 598 JPEG pictures at 640 by 360, 49.1 MB, which no general compressor shrinks much.

## Change

**Text archives are carried as one Brotli stream over a stored zip.** `npm run bundled:fetch` still downloads
each locked archive and verifies it against its content pins and the content contract first. It then writes the
burrito (`metadata.json` and `ingredients/`, the files the pins cover) as a zip with no compression, entries
sorted, one fixed timestamp and a comment naming the recipe, compresses that whole file with Brotli (window 24)
and writes `content/bundled/<name>.br`. The carried bytes are derived, so they are not pinned; they are
reproducible, and the fetch reads the file back, decompresses it and verifies the result against the same pins
and the contract before it counts. A carried file already present is kept only when it decompresses to a zip of
this recipe whose content matches the pins.

Measured by the lead on the v0.0.4 archives (MB):

| Archive | Door43 zip | Brotli quality 9 | quality 11 | xz -9e |
|---|---|---|---|---|
| `en_ult` | 8.88 | 3.88 | 3.24 | 2.95 |
| `en_tn` | 8.77 | 5.70 | 5.02 | 4.97 |
| `en_tw` | 2.44 | 1.46 | 1.25 | 1.25 |

Quality is chosen by measurement on a 4-core machine, all archives compressing at once: quality 11 gave
16.43 MB for the 13 text archives and took 290 s (`en_ust` alone 288 s); quality 10 gave 17.15 MB in 88 s. The
bound was about three extra minutes for the whole fetch, so the recipe is quality 10. Decoding is fast at any
quality (`en_ust`, 99 MB, in 0.2 s in Node and 0.3 s in the Java decoder on a desktop).

**The phone decompresses before it adopts.** `modules/uw-archive` gains `decompress(from, to, maxBytes)`:
Android streams `org.brotli.dec.BrotliInputStream` to a file, iOS streams the Compression framework's
`COMPRESSION_BROTLI` through the loop that already inflates zip entries (iOS 15 and later; the app's target is
16.4). Both stop at a byte limit, as `extract` does, and report a stream that is cut short or damaged as
unreadable. The Bundled platform adapter (`src/platform/bundled.ts`, with its logic in `src/platform/carried.ts`
so it runs under test in Node) opens a carried file by decompressing it into the cache directory and returns
that zip's address, so **the Bundled port is unchanged**: `open` still returns a zip the Files port adopts, the
memory adapter and every scenario are untouched, and the one install path still verifies every ingredient's md5
after unpacking. One archive is decoded at a time, so one 16 MB decoder window is in memory. The decoded zip
lives under the cache directory, which `Files.adopt` already treats as a handed copy and deletes once it has
copied it; the adapter deletes what it wrote when decoding fails, and clears its directory when the app starts,
so nothing decoded stays on the phone after placement. A carried file that does not decompress is `files.io`,
or `files.no-space` when the phone is full, and the placement that ON-5 already retries on the next start
handles both.

**`bytes` means the zip the phone adopts.** The lock (version 4) and `src/platform/bundled-archives.ts` record,
for each archive, the size of the stored zip the phone adopts and unpacks, measured when the lock was resolved.
Its one reader in the kernel is the free-space check before an install (`needed` in `src/lib/packs/install.ts`),
which was 36 MB for 240 MB of content and is now the real figure. It stays approximate and gates nothing:
`metadata.json` carries the converter's version, and the picture encoder can move the Image Pack by a little.
What a build carries is reported by `npm run bundled:fetch`, per archive.

**Metro and the bundle check** carry `.br` in place of `.zip` (`metro.config.mjs`); `npm run bundle` stands in
for and counts `.br` files.

**Story pictures are carried as WebP at quality 50.** The Image Pack is still built from the JPEG pictures
`en_obs` cites, by the kernel's own builder, and verified against the lock. `bundled:fetch` then re-encodes
every picture with `sharp` (libwebp, quality 50, effort 6), rewrites the ingredient paths to `.webp`, the type to
`image/webp` and each md5 and size, and validates the result. The lock pins the source pictures (the JPEG
ingredients digest) and the recipe (format, quality, effort); the WebP bytes are derived and may differ between
libwebp versions, so they gate nothing. The carried burrito says what it is: its flavor records that the
pictures are re-encodings, of which format, by which recipe, and the digest of the JPEG ingredients they were
made from. A frame cites `obs-en-01-01.jpg`; the corpus now finds the picture whose name matches without its
extension, a language's own picture still first, so a carried WebP pack, a JPEG pack built on the phone from
the catalog and a language override all show. A 40-picture sample measured 32 percent of the JPEG bytes, about
15.7 MB for the pack.

## Alternatives

- **xz in place of Brotli.** About 4 percent smaller than Brotli quality 11 overall (table above). Node has
  Brotli built in for the build on every machine that builds (Linux CI, EAS on Linux and macOS), iOS has it in
  the Compression framework, and Android needs one small pure-Java decoder. xz needs a native or WebAssembly
  npm dependency to build with and a decoder on both phones. Not worth 4 percent.
- **Brotli quality 11.** 0.7 MB smaller (4 percent of the text) for 200 more seconds on every build that has no
  cache. Over the bound; the constant is one line if the bound moves.
- **Compress each entry better and keep a plain zip.** Keeps the phone unchanged, but the gain is in sharing
  history across entries, which a zip cannot do.
- **Unpack at build time and carry the directories.** Rejected in the first proposal for the same reasons: it
  skips the install path and multiplies the asset count by thousands.
- **AVIF pictures.** Smaller than WebP, and the owner asked for the smallest; Android below 12 has no decoder,
  and those are the phones the leaders own.
- **Keep the JPEG names for WebP bytes.** Old builds would find the pictures, but the burrito would lie about
  its ingredients.
- **A release step on the Bundled port for the decoded zip.** Not needed: `Files.adopt` already removes a handed
  copy under the cache directory. The port, the memory adapter and the port contract stay as they are.
- **A newer Brotli decoder for Android.** Maven Central's `org.brotli:dec` is 0.1.2 from 2017-05-07 and nothing
  newer is published there (`maven-metadata.xml`, read 2026-12-08). `commons-compress` 1.27.1 and
  `okhttp-brotli` 4.12.0 depend on that same version (their POMs, read the same day), and the format is frozen
  by RFC 7932. Its source is in `google/brotli`, which the lead reports is maintained; that was not checked
  here. `brotli4j` is JNI with a native library per CPU type. Recorded in `docs/exceptions.md` against section
  6's twelve-month test.

## Rules affected

- Rule 4 shared roots touched: `modules/uw-archive/` (the `decompress` function, the Android dependency),
  `src/platform/` (`bundled.ts`, the new `carried.ts`, `errors.ts` gains the IO failure mapping `files.ts` had,
  `ports.ts` hands the archive module to the Bundled adapter, `archive-files.d.ts`, the generated
  `bundled-archives.ts`), `metro.config.mjs`. `src/lib/ports.ts`, `src/lib/kernel.ts` and `src/lib/domain/*` are
  not touched.
- Rule 1, new content shape: the Story images row in `docs/content-contract.md` admits `image/webp` beside
  `image/jpeg` and says how a picture answers a frame; the fixture bundle carries a WebP-shaped Image Pack.
- Section 6: `sharp` is a new development dependency (Apache-2.0, prebuilt for Linux and macOS, replaces
  nothing; there was no picture encoder). `org.brotli:dec` 0.1.2 is a new Android dependency of
  `modules/uw-archive` (MIT, pure Java, 98 KB, no network) and is an exception to the maintained test, recorded
  in `docs/exceptions.md`.
- Section 10 holds: content still enters only as a burrito with provenance, verified ingredient by ingredient
  after unpacking; a failure is still an event with a code.
- ADR 0015 gains a dated note; its decision stands. ADR 0006 gains nothing: the carried Image Pack is still the
  app-written burrito, re-encoded at build time and saying so.

## Measured after the change

Live lock and fetch on 2026-12-08, 4 cores, nothing cached. The lock is version 4 after the text change and
version 5 once it pins the picture recipe.

| | Before | After |
|---|---|---|
| 13 text archives | 35.74 MB | 17.12 MB |
| Image Pack | 37.84 MB (598 JPEG, 49.10 MB of pictures) | 15.02 MB (598 WebP, 15.52 MB of pictures) |
| Carried in all | 73.58 MB | 32.14 MB |
| `npm run bundled:fetch`, nothing cached | 30.7 s | 111.9 s |
| `npm run bundled:fetch`, everything cached | not measured | 13.0 s (measured after the text change) |
| The zips the phone adopts and unpacks | 294.8 MB | 261.3 MB |

## Not settled by this proposal

- A build at v0.0.4 or older admits a WebP Image Pack (its validator takes any `image/` type) but looks pictures
  up by exact file name, so it would show none from one. No path hands it one: a transfer offers a Language Pack
  or the app, never the Image Pack (`prepareOffer` in `src/lib/transfer/sender.ts`), and a catalog download on
  that build writes JPEG. Only a WebP Image Pack imported as a file would do it.
- A catalog update of the Image Pack (LA-7) replaces the carried WebP pack with the JPEG pack the phone builds,
  about 49 MB where the carried one unpacks to 16 MB. The scenario proves a JPEG pack taking the carried pack's
  place after a removal; no fixture release lets it call `update` on the Image Pack.
- First launch wrote the text three times (decode, adopt, unpack) where `main` writes it twice. The first device
  CI run of this change measured it: the Android emulator reached "ready offline in English" in 33 and 34 s,
  against 16 and 18 s on `main`. `Files.adopt` in `src/platform/files.ts` now moves a file that is already under
  the cache directory or the iOS Inbox into place instead of copying it and deleting the original, and falls back
  to the copy when the move is refused. Every import path gains the same saving; a file the system only lends
  (a `content://` address) is still copied. The time after this change is in the progress tracker.
