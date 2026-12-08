---
status: accepted
---
# The app ships English content inside it

On 2026-11-06 the requirements owner decided that the app ships with the English content and Open Bible Stories built in, all of it: the English default Language Pack, the stories and their helps, and the Image Pack, so a fresh install reads offline with no download (PRD decision 105, ON-5, `docs/proposals/2026-11-06-english-inside-the-app.md`). We made the app's own binary a fourth pack source, `bundled`, beside the catalog, a peer and a file, rather than a second way for content to arrive: the carried content is the same Door43 burrito archives, pinned by release and content in a committed lock (`content/bundled.lock.json`), fetched and verified by `npm run bundled:fetch` on every native build, carried as Metro assets, read through a Bundled port and installed by `packs.placeBundled()` through the one install path (ADR 0005), so checksums, provenance, atomic replacement and events are unchanged. A table, `bundled_packs`, remembers every carried pack that has been on the phone, so a leader who removes English never gets it back unasked, and a catalog update replaces a carried release like any other (LA-7). This is hard to reverse because every installed phone records burritos whose source is `bundled`, journals that replay them, and leaders who never downloaded English; taking it out later means a release that leaves those phones without content they never chose to download. The cost: about 71 MB more in the app binary for every leader, including those who never read English, a phone that holds both the archives in the binary and the unpacked packs (about 347 MB after first launch, measured in the sim and estimated for the binary), a lock to refresh when English releases move (a weekly job reports drift), and builds that need Door43 to be reachable. A replayed journal places from the replaying device's Bundled port, so a phone's placement replays only where that port carries the same archives.

On 2026-12-06 the lock moved from zip bytes to content (lock version 2). Door43 regenerates every `/sb/` archive
when its converter `go-rc2sb` changes (v0.9.0 to v0.9.1 rewrote every archive, most only in
`meta.generator.softwareVersion`), so a sha256 of the zip failed every build while the content stayed the same. Each
archive now pins what its `metadata.json` records: the primary repository and revision, the upstream repositories
and revisions, the ingredient count, and one sha256 digest over the sorted path, md5 and size of every ingredient.
`npm run bundled:fetch` accepts new bytes with the same pins and refuses a changed, added or removed ingredient or
a moved revision; the content contract validator still checks each ingredient's md5 against its bytes, and the
Image Pack, built here from `en_obs`, is pinned the same way. The size each archive records is approximate and
gates nothing; the app shows it as the download size of a carried pack.

Later on 2026-12-06 the lock (version 3) also pins the rest of `metadata.json`: one sha256 per top-level section
(`identification`, `copyright`, `languages`, `type`, `ingredients` and the others), over that section with its keys
sorted, leaving out only `meta.generator` and `meta.dateCreated`. Version 2 left out the title and the licence
statement the corpus shows as every story's provenance, and an ingredient's scope, so a rewritten title or licence
passed `bundled:fetch`; that broke the rule that provenance travels with content unchanged. A changed section is
drift for `bundled:lock` and refused by `bundled:fetch`, named by section.

On 2026-12-08 what a build carries changed form, not content (PRD decision 108,
`docs/proposals/2026-12-08-smaller-carried-content.md`). Each locked archive is still downloaded and verified
against its pins and the content contract; `npm run bundled:fetch` then writes the burrito as a zip with no
compression and compresses that one file with Brotli, and the build carries `content/bundled/<name>.br`. The phone
decompresses a carried file into its cache directory, and the Bundled port hands the install path the same kind of
zip as before, so placement, checksums, provenance and events are unchanged. The 13 text archives went from
35.7 MB to 17.1 MB. The carried bytes are derived from pinned content and are not themselves pinned. The lock
(version 4) records, as each archive's size, the zip the phone adopts rather than the Door43 download; it is still
approximate and gates nothing, and nothing in the app shows it: its one reader is the free-space check before an
install. The cost stated above changes: the binary carries less, and for a moment during first launch the phone
holds a decoded zip in its cache beside the copy being unpacked.

The same day the pictures changed too (PRD decision 109). The build still writes the Image Pack from the JPEG
pictures `en_obs` cites and verifies it against the lock, which pins those source pictures; it then re-encodes each
as WebP (quality 50, effort 6), and the carried burrito records in its flavor that its pictures are re-encodings,
by which recipe and of which source pictures, under the release's unchanged provenance and licence. The lock
(version 5) pins the recipe beside the source; the WebP bytes are derived and gate nothing. The Image Pack went
from 37.8 MB to 15.0 MB carried, and the carried content as a whole from 73.6 MB to 32.1 MB. A build from
before this change looks pictures up by exact file name and would show none from a WebP pack; no path hands it
one, because a transfer sends a Language Pack or the app and never the Image Pack.
