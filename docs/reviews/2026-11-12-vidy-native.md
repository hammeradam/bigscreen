# Vidy native playback — 2026-11-12

Implementation, final regression verification and development-package rebuild
are complete. No TV installation or launch is authorized by this delivery.
Physical TV/provider acceptance remains unverified.

The user approved the [design](../superpowers/specs/2026-11-12-vidy-native-design.md)
and [inline implementation plan](../superpowers/plans/2026-11-12-vidy-native.md).
The earlier [investigation](2026-11-12-movy-vidy-investigation.md) is historical.

## Resulting behavior

Vidy is selectable in Settings and playback setup, with TMDB movie/episode
routes and `progress`-based resume/start-over. The default provider is unchanged.
Direct captures supported unencrypted fMP4 HLS VOD and plays through existing
controls; browser preview retains the embed. Native progress, episode launches,
subtitle claims and fallback retain Vidy identity. **Open Vidy** skips capture
once for that provider/title, avoiding a loop or suppressing another provider.

The capture deliberately chooses the highest offered numeric quality. If already
selected, it switches through an alternate offered quality to establish fresh
source ownership. It requires a post-action playlist request and changed,
ready video source; ambiguous or unsupported sources stay in the provider.
The selected rendition is preserved, including 2160p when offered and supported.
This is not an adaptive master containing every quality choice. It does not
promise 4K availability/decoding for every title or device. UI changes or a source
without verifiable quality controls can cause web fallback.

A dedicated native relay registers MAP/init/media resources and rewrites them to
opaque local routes. The app sends the existing trusted-TV header; the provider
and phone cannot access these routes. The relay permits only demonstrated CDN
hosts/paths, pins public DNS addresses, validates redirects and bounds bytes,
concurrency, request duration and registration lifetime. It supplies only the
fixed Vidy Referer demonstrated by the access probe. No cookie forwarding,
private API-signing reconstruction, general URL-fetch endpoint or persisted
source addresses were introduced. Vidy fragments use the normal fMP4 loader,
without VidSrc's PNG-prefix preprocessing.

Captions are matched to the chosen source directory and language filename,
collected in memory and emitted only after final source stability. They start
Off and failed/missing captions do not prevent picture playback. Unsupported
HLS structures (keys, byte ranges, live, external media groups and unknown URI
directives) remain in the web player. Native diagnostics distinguish Vidy and
`hls-fmp4`; decoded-frame counters are required before startup is considered
picture playback. WebKit's decoded counter is supported when quality counters
are unavailable. Dimensions alone and audio-only timelines are insufficient.

## Access and live picture evidence

All live playback tests were muted before playing. Fresh browser contexts and
temporary relay processes closed after each probe. No source URLs, signatures,
raw response bodies or cookies are written to this record.

The bounded access probe for Dune found:

- Playlist without provider headers: HTTP 403, 150 bytes.
- Referer only: playlist HTTP 200, 254,513 bytes; init HTTP 200, 1,210 bytes;
  first fragment HTTP 200, 143,981 bytes.
- Origin only: playlist 403; init and fragment 200.
- Referer plus Origin: all three 200.
- A fresh unrelated-origin hls.js player with the provider page closed decoded
  1920×1080, 53 frames at 2.015 s; seeking advanced to 21.015 s and 129 frames.

A subsequent probe used the actual production VidyCapture script and actual C#
VidyHlsRelay through a temporary local listener, after closing each provider
context. This specifically establishes transport/decoder behavior, not an
installed-TV or full-app remote-control acceptance pass.

Final post-review probe:

- Dune: Part Two (693134): highest offered quality selected; decoded
  3840×2160, 53 frames at 2.010 s, seek advanced to 21.015 s, no fatal hls.js
  errors. Manifest/init/media responses observed by the independent player
  were all HTTP 200. Captured 24 valid WebVTT tracks including Hungarian
  (`hun`, 63,732 characters).
- Breaking Bad S1E1 (1396/1/1): highest offered quality selected; decoded
  3840×2160, 53 frames at 2.003 s, seek advanced to 21.015 s, no fatal hls.js
  errors. Independent-player requests returned 200. This selected source
  exposed no captions; none were invented.

Earlier live relay registration rejected the source's inert
`EXT-X-ALLOW-CACHE:YES` tag. A regression reproduced that rejection; the parser
now explicitly permits YES/NO for that directive and still rejects unknown
external references. The final live probe passed using the corrected parser.

## Review and fixes

One independent reviewer examined the working-tree integration, its trust
boundaries and the approved spec/plan. It identified no Critical issues and
reported the following Important issues, each reproduced before fixing:

- An old history playlist could be captured for a newly loading video. The
  new test failed against the original script; source selection now requires
  a fresh post-action request and changed/ready video before capture.
- Subtitle events emitted before final stability could contaminate a later
  attempt in the same generation. The abandoned-capture test failed first;
  caption payloads are now staged until the accepted source is stable.
- A delayed subtitle response could be labeled with the next language. The
  300 ms delayed-response test failed first; capture now waits within its
  budget and matches source directory plus normalized language filename.

All five capture regressions passed after the fixes. The review's duplicate
Vidy enum entry was also removed. No additional review was requested. These
checks do not certify the physical TV, long sessions, actual public DNS/redirect
outcomes for all sources or end-to-end remote controls.

## Verification record

Evidence logs are in the local ignored implementation workspace
`.superpowers/sdd/2026-11-12-vidy-native/`. The probe scripts are temporary
`/tmp/bigscreen-vidy-access.mjs` and `/tmp/bigscreen-vidy-production.mjs`;
requests/session material remain in memory.

- Baseline `npm test`: exit 0, 237 tests / 44 files.
- `node --check /tmp/bigscreen-vidy-access.mjs` and its execution: exit 0,
  header matrix, muted independent picture and seek evidence above.
- `node --check /tmp/bigscreen-vidy-production.mjs` and final execution:
  exit 0, production capture/relay movie and episode picture evidence above.
- `npm test -- tests/vidy-handoff.test.ts`: observed RED for missing provider/
  handoff, provider-scoped fallback and picture guard, followed by GREEN.
- `npx playwright test tests/browser/vidy-handoff.spec.ts
  tests/browser/vidy-capture.spec.ts`: four passed before review fixes.
- `npx playwright test --config /tmp/bigscreen-vidy-playwright.config.mjs
  vidy-capture.spec.ts`: five passed after the three review regressions failed
  first. The isolated config avoids unrelated app builds while testing scripts.
- `npm run test:native`: observed missing-relay/host behavior failures, then
  passed 1003 HTTP integration checks and 37 policy/bounds checks, including
  authorization, redirect rejection, four-request concurrency, cancellation,
  replacement, expiry and fMP4 preservation.
- After adding picture-guard and episode/progress cases, type checking, lint,
  formatting and `npm test` passed: 247 tests / 45 files.
- Final `npm run check`: exit 0. Types, lint, formatting and builds passed;
  247 unit tests / 45 files, 176 browser tests, 58 Direct-host browser tests,
  1003 native HTTP integration checks and 37 policy/bounds checks passed.
- After strengthening the stale-history fixture to include working quality
  buttons without a fresh playlist, the isolated five capture regressions
  passed again (14.8 seconds), including the bounded 12-second refusal path.
- `git diff --check`: exit 0. Documentation-link and schema assertions passed.
- Final `npm run build:direct`: exit 0; native checks passed and Tizen Release
  compiled with zero warnings/errors. Built
  `artifacts/CineSphere-Direct-0.1.0-dev.tpk` with the default development
  signature. No TV was contacted, installed or launched; a TV-specific package
  still needs its selected signing/deployment path when authorized.

## Delivery decisions and limits

The initial delivery stayed on `feat/vidy-native` with the uncommitted
VidLink/diagnostic dependencies preserved. The user subsequently authorized
committing the integration and merging back to main; the local integration
record below describes the resulting commit and preserved unrelated UI edits.

The highest offered rendition is selected through the provider's existing UI,
without invented adjacent URLs or fabricated master metadata. If provider UI
or source ownership cannot be established, web fallback is preferable to a
misattributed stream. Its cost is that supported sources may sometimes remain
in the external player. Only the observed CDN family is supported natively.

Physical TV picture/audio, sustained 4K, remote/phone controls, caption timing,
resume/Next, long sessions/expiry and fallback still need explicit user sign-off.

## Local main integration — complete

The user requested merging back to main. The Vidy integration and its required
VidSrc quality, VidLink/DASH and diagnostic prerequisites were committed as
`524b9c4ec00171c0c773655ec281583c4003ef1e`; `git merge --ff-only feat/vidy-native` then exited 0 on main.
Both branches originally pointed to 2901119. No remote is configured, so no
pull or push was performed.

The exact staged integration tree passed `npm run check` (exit 0): 247 unit,
176 browser, 58 Direct-host, 1003 native HTTP and 37 policy checks, plus types,
lint, formatting and builds. Post-merge `npm test` exited 0: 247 tests passed.
`git diff --check` exited 0. The five unrelated seek-preview/UI files were
restored after the merge and their SHA-256 hashes matched the pre-merge copies;
they remain uncommitted. The feature branch was removed after verification.
Nothing was installed or launched on TV. Physical acceptance remains open.

## TV installation — 2026-11-13

At the user's request, built and installed the current clean tree without
launching the app. `npm run build:direct` exited 0: TypeScript/Vite app and
phone builds, 1003 Direct HTTP integration checks, and the native app build
with zero warnings/errors. The Direct test project still reports the known
`NetworkDeviceControls.cs:93` nullable warning. The build manifest is commit
`3f623112478c72a555ef070016870efbb8a8a174`, `dirty: false`, build
`91896f73b1f4db1f`.

The development TPK's embedded manifest matched the generated manifest. The
previous signed package was preserved under `artifacts/rollback/`; the new
package was signed with the `bigscreen` profile, its embedded manifest was
verified again, and `tizen install -n
artifacts/tv-update/CineSphere-Direct-0.1.0-signed.tpk -t QE65S90FATXXH`
exited 0 with `Tizen application is successfully installed.` The app was not
launched. Physical Vidy picture/audio, quality, controls, subtitles,
resume/Next, expiry and fallback acceptance remain open.
