# Tulsa King latest attempts — 2026-11-14

Initial read-only investigation complete; user authorized investigation and
repair of both errors. Investigation, repairs and automated verification are
complete. Signed TV build `9d64aeb8e21d7fc6` installed without launch; physical
TV acceptance remains pending.
Follow-up stays in backlog item 15 (Vidy acceptance), with diagnostic detail
relevant to item 20. The initial read-only pass made no playback, installation
or source-code changes.

Repair approach: reproduce each episode using the production capture script
and relay with muted playback; retain bounded failure categories where errors
are discarded; add failing regressions for established causes, implement and
run focused plus repository checks. Record evidence here as each stage ends.
Open work remains solely in backlog item 15. Physical acceptance requires user
sign-off.

On installed build `6d851860aaa5be82`, current-run attempt 3 requested Vidy
capture at 2026-11-13 23:15:22.309 UTC and recorded `CaptureTimeout` at
23:16:57.521 UTC, about 95 seconds later. There was no Captured or Claimed
stage. Provider progress identifies S01E01 as `tv:153312:1:1`, last observed
at 23:17:03.667 UTC with position 93.828 s and duration 2490.385 s. This
associates S01E01 with the timed-out provider session; the diagnostic record
itself deliberately omits title identifiers.

Attempt 4 is a different episode: `tv:153312:1:2`, duration 2238.570 s,
matching the captured native stream. It captured at 23:17:12.575 UTC,
was claimed at 23:17:13.123 UTC, paused at position 14.788 s at
23:17:29.580 UTC and reported StreamError at 23:17:51.152 UTC. Its
3840×1920 metadata does not explain the S01E01 capture timeout.

VidyCapture requires a fresh playlist request, changed and ready video source
after quality selection, supported playlist structure and stability through
subtitle collection. Its final catch discards the exception; the journal
cannot distinguish which of these failed for S01E01. The Vidy fatal HLS
handler likewise collapses errors to a generic message. Exact provider/CDN,
format or decoder attribution is therefore unsupported by this record.
Zero frame counters alone cannot establish absent picture on Tizen hardware.

Evidence commands: `sdb devices` and `sdb forward tcp:19376 tcp:9376` exited
0. Python urllib GET requests with `X-CineSphere-TV: 1` to `/tv/build`,
`/tv/diagnostics` and `/tv/provider-progress` returned JSON successfully.
Snapshots are `/tmp/bigscreen-tulsa-latest-{build,diagnostics,progress}.json`.
The exploratory `/tv/progress` request returned HTTP 404; the correct endpoint
is `/tv/provider-progress`. `sdb dlog -d` exited 0 with no output.
Source inspection confirmed the 95-second host cover expiry and swallowed
capture exceptions. No physical/provider acceptance is marked passed.

## Reproduction and repair progress

Both failures reproduced using muted fresh provider contexts and the actual
native relay, with provider contexts closed before independent playback.

S01E01's source is a `/fine/` master with TS video and separate audio. Quality
selection changes HLS levels in the same MediaSource, and its child playlists
have extensionless addresses. The old `/vd/` fMP4 capture never proves a fresh
source and eventually times out. A temporary instrumented production capture
recorded repeated `unproven source` failures. The repair captures only a fresh
master observed after capture-session initialization, selects the highest
advertised rendition and its declared default audio, fetches both child VOD
playlists in the provider context, and registers an opaque native master and
children. S01E01's observed default is English; alternative audio tracks are
not included by this bounded two-child handoff. DRM/live/byte ranges and
unregistered child playlists remain unsupported.

S01E02's fifth fragment returned HTTP 200 upstream with Content-Length
17,289,212; the native relay rejected it against its 16 MiB bound and emitted
502. hls.js exhausted its fragment retries, matching the delayed fatal error
while paused. The fragment bound is now 32 MiB with concurrency reduced from
four to two, preserving the 64 MiB aggregate in-flight payload bound. This is
not a claim about total process memory (buffers and completed responses add
overhead). The same fragment now returns 200 and paused playback remains
error-free for the full 60-second probe.

Capture failures now report deduplicated controlled reasons through the native
journal and phone allowlist, with generation checks and no raw error/URL data.
Fatal HLS network failures retain a bounded HTTP status in the visible error;
network and media processing failures have separate journal categories.

Regression evidence so far:

- `npx playwright test --config /tmp/bigscreen-vidy-playwright.config.mjs vidy-capture.spec.ts --grep 'fresh TS'`: exit 1 before capture support (no capture), exit 0 after it.
- `npm run test:native`: exit 1 before the fragment repair at the exact
  17,289,212-byte regression; later exit 1 before capture diagnostics at the
  missing controlled capture reason. After repairs, 1040 integration and 37
  policy/bounds checks passed (subsequent additional negative checks pending).
- The bounded-capture-reason browser test failed before diagnostics existed.
  The error-message unit test failed before the classifier existed.
- `npx playwright test tests/browser/vidy-capture.spec.ts tests/browser/vidy-handoff.spec.ts tests/browser/vidy-startup.spec.ts`: exit 0, 13 passed before diagnostic additions. Existing refusal tests were updated to assert the newly intentional controlled diagnostic instead of silence.
- `node /tmp/bigscreen-tulsa-probe.mjs` after repair: exit 0; both actual
  production captures succeeded. Independent actual-relay probes decoded
  S01E01 at 1296×648 and S01E02 at 3840×1920, with separate audio requests for
  E1 and the formerly rejected fragment returning 200 for E2. Both paused at
  about 14.95 s and stayed without fatal/nonfatal HLS errors for 60 s.

Full repository checks and independent code review are running. No TV package
has been installed or launched for this repair, and no physical acceptance is
marked passed.

## Review corrections

Independent read-only review identified four issues; each was repaired:
startup masters requested before the first poll, child `.m3u8` fetches
invalidating master ownership, redirected children retaining their original
master references, and unquoted audio URIs escaping opaque rewriting.

Initial startup resource timing is accepted only when this is the first
capture session and the browser navigation entry identifies the current
complete document URL. SPA navigation and replacement generations still
require fresh resource observations. Capture-owned child requests are excluded
from source ownership comparisons; final child response bases are used in both
the master and native bundle. Native master attributes require quoted URI
values.

The preloaded-master regression failed before the timing repair. A real
Resource Timing fixture exercises `.m3u8` child requests; its redirect response
URL is modelled at the fetch boundary because Playwright routing does not
intercept subsequent redirects to the synthetic host. Removing the production
child-request exclusion makes this test fail with CaptureSourceUnproven.
Unquoted-URI registration failed its new native assertion before rejection was
added. Final capture-only run passed 12 cases, including preservation of SPA
stale-source rejection. Native checks passed 1048 integration and 37 policy
checks after these changes.

The first broad `npm run check` passed 268 unit and all app browser tests,
then reported `hides next when the phone disconnects` failing with ENOENT
for Playwright trace artifacts. A concurrent focused run had reused the same
output directory. Focused output directories are now isolated and a fresh
complete sequential `npm run check` is running. This is recorded as a failed
verification attempt, not a passing suite.

A separate initial S01E01 seek probe stopped on a nonfatal startup
bufferStalledError during the broad suite, despite subsequent advancing
picture. Its fresh rerun decoded/paused and sought beyond 62 s with English
audio and no HLS errors. The probe now treats fatal/network errors as failure
and retains recoverable stall events in its output instead of treating every
hls.js warning as fatal. S01E02 independently sought beyond 62 s with no
errors. Final fresh capture/relay probes are running against the delivery tree.

Final delivery-tree live checks completed: `.local/dotnet6/dotnet build
/tmp/bigscreen-vidy-live/Live.csproj` exited 0 (0 warnings/errors), then
`node /tmp/bigscreen-tulsa-probe.mjs` exited 0 with both captures. Actual
production-relay playback probes (`node /tmp/bigscreen-tulsa-relay-probe.mjs
1 4` and `... 2 4`) exited 0. S01E01 decoded 1296×648, paused near 14.95 s,
then sought to 62.016 s with 459 decoded frames and Eng.Original/en audio.
S01E02 decoded 3840×1920, paused near 14.95 s, then sought to 62.010 s with
414 frames. Both final probes recorded zero HLS errors. Python JSON assertions
on these logs confirmed decoded frames, position beyond 62 s, and absence of
fatal/network errors. Final evidence logs:
`/tmp/bigscreen-tulsa-delivery-{capture,e1}.log` and
`/tmp/bigscreen-tulsa-delivery-e2.log`.


## Completed verification and installation

- `npm run check`: exit 0. Type/lint/format/build checks, 268 unit tests,
  205 app browser tests, 60 Direct companion tests, 1048 native HTTP integration
  checks and 37 native policy/bounds checks passed. Log:
  `/tmp/bigscreen-tulsa-check-final.log`. No competing Playwright run shared
  its output directory in this final run.
- `TIZEN_CLI=/Users/hammeradam/tizen-studio/tools/ide/bin/tizen SDB_CLI=/Users/hammeradam/tizen-studio/tools/sdb npm run build:tv -- --no-deploy --no-tests`:
  exit 0. Native Tizen builds reported 0 warnings/errors, app and phone bundles
  built, previous signed package/manifest preserved in artifacts/rollback,
  signed with bigscreen. Native tests were skipped here because the complete
  check above had already passed. Vite's existing large-chunk advisory remains.
  Log: `/tmp/bigscreen-tulsa-tv-build.log`.
- Python ZipFile/JSON assertion: exit 0; signed package's embedded manifest
  exactly equals artifacts/tv-update/build-manifest.json, build
  `9d64aeb8e21d7fc6`.
- `node scripts/release.mjs check-signed --path artifacts/tv-update/CineSphere-Direct-0.1.0-signed.tpk`:
  exit 0, reported signed.
- `node scripts/release.mjs install --tizen /Users/hammeradam/tizen-studio/tools/ide/bin/tizen --signed '/Users/hammeradam/Documents/ChatGPT/big screen/artifacts/tv-update/CineSphere-Direct-0.1.0-signed.tpk' --device QE65S90FATXXH`:
  exit 0, `Tizen application is successfully installed.` Log:
  `/tmp/bigscreen-tulsa-tv-install.log`. App was not launched. Pre-install
  read-only status showed the app inactive; the TV's prior build was
  e3a66223595d764d (newer than the initial investigative snapshot).
- `git diff --check`: exit 0.

This closes investigation, repairs, review and installation. The original
Vidy acceptance task remains open in backlog item 15. Reopen CineSphere and
verify both episodes' picture/audio and controls on the physical TV; no such
check has been marked passed without user sign-off. Existing unrelated
workspace edits remain uncommitted and preserved.
