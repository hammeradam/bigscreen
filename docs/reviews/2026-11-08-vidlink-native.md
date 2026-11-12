# VidLink DASH native handoff — 2026-11-08

Implementation authorized by the user after the [feasibility investigation](2026-11-08-vidlink-stream-investigation.md).
VidLink now requests capture on Direct launches, transfers an observed static
DASH MPD through the launch/generation-bound bridge, and plays through the app's
existing controls with bundled dash.js 5.3.0. This is app-native playback in the
existing HTML video/NUI WebView architecture, not a new AVPlay backend.
The current installed TV package has not changed. Physical acceptance is open.

## Behavior

The provider script observes the actual `surge.flooderrr.store` MPD request,
fetches bounded XML in its session, and collects SRT/WebVTT text from the
already-observed source response (with track URLs as fallback). SRT
commas become WebVTT decimal points and a WebVTT header is added. Subtitle
capture has a 12-second total budget, 2-second per-track timeout, 64-track and
4-MB combined bounds. The app's captured subtitle menu still starts Off.

The host accepts DASH captures only from an active opted-in VidLink document
at the matching navigation generation. It registers the manifest with the relay,
returns to the app, and delivers the transport, provider, local opaque URL,
video codecs and subtitle labels once to the trusted app document. The upstream
address and source cookies never enter the delivered app payload. Malformed
generation/release messages are ignored. VidSrc HLS capture stays restricted to
its own opted-in provider document.

The player validates the exact loopback relay route and video-codec list before
using dash.js. Relay requests carry the existing trusted-app header. Unsupported
HEVC produces an explicit error with **Open VidLink** rather than accepting
an audio-only timeline as successful picture playback. Startup has a 30-second
budget. Retry keeps the active relay; leaving the player sends a launch-bound
release. Progress, Continue/Start over, Next and fallback retain VidLink identity.
A fallback launch skips capture once. Playback errors omit upstream addresses.

## Relay boundaries

Only resources registered from a supported MPD are reachable, through random
opaque session routes. There is no caller-provided fetch URL. The relay accepts
only the observed HTTPS CDN host and `/sacdn/dash/` directory, resolves and
validates media locations, strips safe informational metadata, rewrites init
and numeric segment templates, and rejects unsupported structures.

Supported profile: bounded static unencrypted single-period DASH, at most 32
representations, 20,000 total segments and 24-hour presentation. Number-based
SegmentTemplate and nonnegative SegmentTimeline repeats are supported. Dynamic,
DRM, external XML references, unrecognized elements, SegmentList/SegmentBase,
Time-based templates and negative repeats are rejected back to provider mode.
The actual observed FFmpeg-shaped MPD, including inert schema hints and signed
query strings, registered successfully; no raw signed fixture is committed.

The native client uses fixed provider Referer/Origin, no cookies, no redirects
and no ambient proxy. It pins a validated public IPv4 address at connect time,
without connecting to excluded DNS answers. Unsupported IPv6-only destinations
fail closed. Media requests are limited to four concurrent operations, eight MB
per response and 15 seconds. Only bounded single byte ranges are accepted.
Existing server validation still requires loopback, the trusted-app header and
an allowed Origin; phone/provider requests cannot use these routes.
Registrations expire after one hour, and new launches/release/disposal cancel
old operations. They are never persisted or exposed in diagnostics.

## Verification

Final verification:

- `npm run check` exited 0 on the fresh final run: types, ESLint, Prettier,
  web/phone builds, 235 unit tests (43 files), 169 browser tests, 58 Direct-host
  tests, 956 native HTTP integration checks and 37 policy/bounds checks passed.
  Output: `/tmp/bigscreen-vidlink-native-check-final.log`.
- `npm run build:direct` exited 0, including native regression checks and the
  actual Tizen target build (zero compile warnings/errors). It produced
  `artifacts/CineSphere-Direct-0.1.0-dev.tpk` with the default development
  signature. No TV was contacted. Output: `/tmp/bigscreen-vidlink-direct-build.log`.
- `git diff --check` exited 0.

Additional evidence:

- New script, host activation, DASH validation, actual engine request and
  trusted-header regressions failed before their corresponding implementations.
- `npm run test:native` passed 956 HTTP integration checks and 37 native policy
  checks after malformed generation/release guards were added.
- Live temporary C# project linked the actual `DashRelay.cs`, registered the
  observed MPD and fetched the rewritten manifest (HTTP 200, 74,725 characters),
  video/audio init fragments (200, 3312/765 bytes) and first video/audio media
  fragments (200, 33951/47499 bytes). This verifies native transport, not decoding.
- Independent review examined transport, manifest rewriting, SSRF restrictions,
  bounds, identity, lifecycle and tests; it reported no actionable findings.
  Review was static and did not certify physical playback.

The first `npm run check` passed types/lint/format, 235 unit tests and 169 browser
tests, then failed 10 of 58 Direct phone tests. Failures were `phone enters secrets without receiving TV values and disconnect
revokes control`, `phone controls native playback and TV mute UI stays in sync`,
`browse opens a movie on the TV through the real host`, `browse plays a show
episode on the TV through the real host`, `the TV forgets a remembered phone
from Settings`, `two phones share the remote and the TV can forget one`,
`long remembered phone names keep Forget inside the pairing dialog` at 1× and
2×, `phone following updates the TV owned library`, and `phone watched controls
update durable TV episode history`.
The targeted rerun `npx playwright test --config playwright.direct.config.ts -g
'phone enters secrets|phone controls native|browse opens a movie'` passed 3/3.
The fresh full check then passed all 58 Direct tests without overlapping native
builds. This does not identify the cause of the earlier transient failures; initial failure
output remains `/tmp/bigscreen-vidlink-native-check.log`. No unrelated phone code
was changed based on this evidence.

## Live subtitle follow-up

The first production-script live probe captured the MPD but zero subtitles.
The provider's track elements have empty `src` attributes: its own player loads
cues. Capture now reads caption URLs from the bounded response of the already
observed same-origin `/api/b/movie/…` or `/api/b/tv/…` request, without constructing
a bootstrap route or transferring cookies. Caption requests remain restricted
to the observed caption CDN. The mock regression was changed to reproduce empty
track sources; it failed before the fix and then passed.

The corrected production script ran on live Dune: Part Two, posted eleven
converted WebVTT languages (including English, 112,044 characters) before a
single DASH capture of the 78,862-character MPD at the test generation. This
is browser capture evidence, not physical subtitle rendering acceptance.
`npx playwright test tests/browser/vidlink-capture.spec.ts` passed 2/2 after
this final native-script change. `npm run build:direct` then exited 0 again with 956 HTTP integration checks and
zero Tizen compile warnings/errors; the development
TPK includes this fix. Output is `/tmp/bigscreen-vidlink-direct-build-final.log`.
No TV was contacted. `git diff --check` exited 0 after final documentation.

## Acceptance still open

On the QE65S90F, verify real HEVC picture decoding, audible synchronized sound,
remote/phone controls, seek/resume/start-over, subtitle selection, return,
quality offered by the captured MPD, extended playback, expiry and web fallback.
The handoff preserves the selected MPD; it does not combine separately offered
source MPDs into a new quality ladder. Desktop codec probing and HTTP success
do not pass these device/provider checks. No installation or launch is included.


## TV log check — 2026-11-08

User asked whether the recent playback used VidLink or VidSrc. Read-only SDB
inspection found QE65S90FATXXH connected. A temporary localhost 19376 forward
allowed GET `/tv/build`, `/tv/status`, `/tv/diagnostics` and
`/tv/provider-progress`, all HTTP 200 with the trusted-TV header. Installed
build is `4bd339c3f86a5717`, matching the local TV-update manifest; its served
app bundle contains the VidLink DASH/codec-error implementation. This confirms
code deployment, not successful playback with that provider.

At inspection the host was in App mode, generation 9, with an empty providerPage.
The current journal retained only 32 navigation/evaluation events, from
20:41:39.794 to 20:41:42.255 UTC, after playback had returned. The previous
session journal also lacked provider launch/capture events in its retained tail.
The 12 persisted provider positions contain key/time/duration/update/watched,
but no provider identity or transport. `sdb dlog -d` exited 0 with zero bytes.
Consequently the retained evidence cannot establish VidLink versus VidSrc, or
successful DASH versus HLS handoff, for that playback. No physical acceptance
is marked passed. A monitored replay or sanitized provider/transport/outcome
history is needed; the diagnostic gap is backlog item 15.

Commands: `sdb devices`, `sdb forward --list`, the temporary forward and
`sdb dlog -d` exited 0; the four HTTP GETs returned 200; `git diff --check`
exited 0. No runtime code or playback settings changed.


### Monitored playback follow-up

User started another stream. Fresh read-only TV GETs returned 200. The retained
journal now shows ProviderOpen at 20:46:31.563 UTC (generation 10), PageLoaded
at 20:46:33.755, and ReturnToApp at 20:46:42.548 (generation 11). The last
acknowledged key remained the resume-start Enter before ProviderOpen, with no
later Back key. This is consistent with an automatic capture/handoff return,
not proof of video decoding. Current status is App mode and providerPage is
empty. The provider position for movie:687163 updated just before the return.
The transitions have null detail and persisted positions have no provider, so
this still cannot attribute the handoff to VidLink/DASH versus VidSrc/HLS.
Remote Web inspector port 7011 did not respond (connection reset); no app
restart/debug launch was attempted. Source/outcome reporting remains item 15.
No TV/provider acceptance is marked passed. Temporary SDB forwards were removed;
`git diff --check` exited 0. No playback settings or runtime code changed.
