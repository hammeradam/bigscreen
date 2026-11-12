# VidLink native-stream feasibility — 2026-11-08

Follow-up: the user subsequently authorized the [native implementation](2026-11-08-vidlink-native.md). This record preserves the investigation-stage findings.

Investigation complete. VidLink exposes usable stream metadata and an observed
DASH MPD. A fresh-origin reference player advanced and sought with the provider
page closed when a test-only request relay supplied provider headers. Full
picture decoding is **not** demonstrated: the installed Playwright Chromium
rejects the sample HEVC codec and played only the supported audio timeline.
Production VidLink remains web-player-only; no runtime code, dependencies,
installed TV package or capture permissions changed in this investigation.

## How it was investigated

Read the current HLS handoff validators/player and the existing VidLink research.
Rechecked [VidLink's official documentation](https://vidlink.pro/), which documents
embeds, not a stable direct-media resolver. Three temporary Node/Playwright
probes used fresh browser contexts, closed popup pages, bounded network waits,
and kept source addresses/session data in memory. Browser contexts closed in
`finally`; no playback server was started. No decryption or DRM workaround was
needed. No source cookie, signed address or bootstrap value is stored here.

The first response-body collector was stopped because it waited on long-lived
responses. Its corrected version bounded body reads and the overall collection.
The probe below uses observed responses from an ordinary provider page; it does
not synthesize or persist the provider's opaque bootstrap route.

## Transport and source metadata

For Dune: Part Two (TMDB 693134), the provider's observed JSON response returned
source `mwVault` and a primary stream with these properties:

- `type` and `deliveryType`: `dash`.
- `requiresProxy`: true; an upstream playlist and required Cookie header were
  present in the response. The cookie value is deliberately omitted here.
- `TTL`: 3600 seconds, with an explicit expiry. These are session candidates,
  not permanent saved sources.
- HEVC format metadata, 480 resolution, duration 9947 seconds.
- An SRT caption list; 11 track elements were exposed by the provider page.
  An observed subtitle response was HTTP 200 with wildcard CORS and actual SRT
  timecodes, rather than a WebVTT body.

The player fetched a rewritten MPD and fragmented MP4 resources through its
`surge.flooderrr.store` relay. Content types were `application/dash+xml` for the
MPD and `application/octet-stream` for init/media fragments. The previous probe
filtered for HLS/video content types, so it missed this transport.

The captured MPD was 78,862 bytes and had no `ContentProtection` elements.
Representations were HEVC `hev1.1.6.L90.90`, 1150×480, declared bandwidth
350,000; and separate AAC `mp4a.40.2`, bandwidth 128,000. It used
`SegmentTemplate`/timelines and separate init/media `.m4s` fragments. The
provider successfully fetched audio init and sequential fragments with HTTP
200. This is incompatible with the current bounded MPEG-TS HLS handoff, which
requires `#EXTM3U`/`#EXTINF`/ENDLIST and deliberately rejects init-map/media-group
structures. Merely widening the current origin allowlist cannot play this MPD.

Two additional ordinary page captures returned the same DASH/HEVC/proxy-required
source family: Fight Club (TMDB 550) advertised 720/480 representations and
15 captions; The Last of Us S1E2 (TMDB 100088/1/2) advertised 1080/720/480 and
32 captions. These are response metadata, **not** verified decoded resolutions,
quality rankings or evidence for every available title/server.

## Access requirements and independent playback

The same observed relay MPD behaved as follows:

- Fetch inside the provider page, credentials omitted: HTTP 200, 78,862 bytes.
- HTTP request without provider headers: HTTP 403, 4,576 bytes.
- HTTP request with provider Referer and Origin: HTTP 200, wildcard CORS,
  78,862 bytes. Replaying the observed request headers also returned 200.
- After closing the provider context, ordinary fetch from the independent
  `https://native-handoff.invalid` test origin failed for the MPD and both
  representations' init/first media fragments.
- A test-only Playwright network relay that supplied the provider Referer/Origin
  allowed the independent page to fetch the MPD: HTTP 200, 78,862 bytes.
  This relay is an experiment, **not** an application proxy implementation.

Thus wildcard CORS on successful provider requests does not establish access
from the app's origin. The provider-header combination was sufficient for the
sample; the minimal header set, IP binding and long-duration/expiry behavior
were not established. Copying the raw upstream URL alone is also insufficient:
its response explicitly supplies a Cookie and marks the source proxy-required.

The independent page loaded only the [DASH-IF reference client](https://dashif.org/dash.js/)
(dash.js 5.3.0 downloaded from its documented CDN), created a new video element,
and used the observed MPD through that temporary relay. It reused neither the
provider page nor its scripts/cookies. Results:

- currentTime 3.010625 seconds; duration 9947; readyState 4; paused false;
  no dash.js errors.
- Seek to 20 seconds advanced to 21.018656 seconds; no dash.js errors.
- Width 0, height 0, total video frames 0.
- `MediaSource.isTypeSupported` returned false for the observed HEVC codec and
  true for AAC. This establishes the independent audio playback/seek path,
  not picture playback or audible sound acceptance in a headless browser.

WebKit was unavailable: its Playwright executable was not installed. Neither
`ffmpeg` nor `ffprobe` was available on PATH; no decoder was installed.
[Samsung's 2025 video specifications](https://developer.samsung.com/smarttv/develop/specifications/media-specifications/2025-tv-video-specifications.html)
describe HEVC support and model/MSE limits, but do not certify this app's NUI
WebView or this source. Physical HEVC decoding remains an explicit device check.

## Implementation implications

A plausible integration captures the actual observed MPD/metadata within the
provider session and transfers it through a new generation/launch-bound DASH
handoff. Preserve transport/provider identity rather than representing an MPD
as an HLS playlist. Use a DASH client or a separately evaluated native DASH
backend; retain the existing player controls/resume UI where supported.

A session-bound native media relay is required for the tested source. It must
validate all MPD resource locations (including BaseURL, templates, redirects and
other external XML references), restrict requests to public permitted media
addresses, bound sizes/concurrency/lifetimes, support cancellation and ranges,
and avoid exposing provider cookies/headers through diagnostics or to the phone.
Do not introduce a general URL-fetch endpoint. Keep expiring metadata only in
memory, refresh by opening a new provider session, and preserve web fallback.
SRT captions need bounded conversion to WebVTT before the existing subtitle
claim mechanism can serve them.

Native integration is recorded as proposed backlog item 15. This investigation
does not change the existing decision to leave the VidSrc segment proxy deferred;
a VidLink relay would be new explicit implementation scope. The main unresolved
acceptance gate is picture decoding on the target TV, followed by audio sync,
quality changes, subtitle conversion, long playback, seeking and expiry.

## Commands and results

- `node /tmp/bigscreen-vidlink-investigate.mjs`: corrected bounded probe exited 0;
  observed DASH MPD, audio fragments and SRT subtitles, video frames 0.
- `node /tmp/bigscreen-vidlink-dash.mjs`: final probe exited 0; extracted MPD,
  exercised the header matrix, then independent dash.js playback and seek.
  Sanitized output is in `/tmp/bigscreen-vidlink-dash-results.log`.
- `node /tmp/bigscreen-vidlink-catalog.mjs`: exited 0; sampled one additional
  movie and one TV episode, both DASH/HEVC/proxy-required.
- `node --check /tmp/bigscreen-vidlink-investigate.mjs`,
  `node --check /tmp/bigscreen-vidlink-dash.mjs`, and
  `node --check /tmp/bigscreen-vidlink-catalog.mjs`: exited 0.
- `git diff --check`: exited 0.

No product code changed, so application suites were not rerun. No physical
TV/provider acceptance is marked passed; the TV was not installed or launched.
