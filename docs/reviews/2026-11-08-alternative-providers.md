# Alternative playback source investigation — 2026-11-08

User requested investigation of other VidSrc domains and other services, with
implementation of promising options. VidLink is added as a separately selectable
web player. Current defaults and the existing VidSrc.buzz direct-stream capture
remain intact. No TV build was installed or launched.

## Evidence and decision

Primary documentation inspected with web fetch/search:

- [VidSrc.sh](https://vidsrc.sh/) and its [API](https://vidsrc.sh/vidsrc/docs/)
  publish movie/episode routes and list older mirror domains. Its page names
  `.sh` as the current main embed domain. It is a different player from `.buzz`;
  its embed HTML contains iframe infrastructure and external scripts rather than
  the `.buzz` subtitle/capture controls. No equivalence is assumed.
- [VidLink](https://vidlink.pro/) documents `/movie/{tmdbId}` and
  `/tv/{tmdbId}/{season}/{episode}`, `autoplay` and `startAt`. It notes that
  its own saved progress can override `startAt`. The page also documents a
  fallback URL, but that is not enabled: the app should not silently switch
  services and a page-load event cannot establish successful media playback.
- [VidFast's official domain directory](https://vidfast.domains/) names
  `vidfast.vc`; its [documentation](https://vidfast.vc/) uses `/movie` and `/tv`
  paths with case-sensitive `autoPlay`. The similarly named `.to` service is
  not assumed to be the same provider.

Parallel Python urllib GET probes with 20-second timeouts returned HTTP 200 for
Dune: Part Two (TMDB 693134) on `.buzz`, `.sh`, VidLink and VidFast.vc. The `.sh`
Game of Thrones S1E1 page (TMDB 1399) also returned 200. `vidsrcme.ru` refused
connection and `vidsrc-embed.su` failed name resolution. These are reachability
observations from this machine, not content or playback acceptance.

Two temporary Playwright/Chromium probes used fresh contexts and bounded waits,
with popup pages closed. Initial results:

- VidSrc.sh navigated to `about:blank`, with no video or observed manifest.
  An explicit interaction retry also stayed blank. Not added.
- VidFast.vc displayed Cloudflare's “Sorry, you have been blocked”, with no
  video or manifest. Not added; no challenge bypass attempted.
- VidLink exposed a video element, duration 9947 seconds (2:45:47), and controls
  including a 480p quality label. After a muted play request and click, its
  clock advanced to 14.02 seconds and subtitle text appeared. `paused=false`,
  `readyState=4`, but `videoWidth` and `videoHeight` were both zero and the
  response filter saw no video/mpegurl content types. This does **not** prove
  decoded picture, resolution, a quality improvement, or independent native
  stream playback. It is enough to offer its documented web player as an
  additional explicit option, subject to physical acceptance.

No signed stream URLs or bootstrap tokens were saved. The temporary probes were
run through Node/Playwright, closed their browser contexts and left no server.

## Implementation

VidLink appears in Settings and initial playback setup. Movie and selected
season/episode routes share the existing positive-ID/timestamp validation.
Continue and Start over forward whole-second `startAt` values. Preference and
progress schemas preserve `vidlink` as a distinct identity, including phone
library types. Provider names are shared by setup and the browser toolbar.

Direct launches allow only HTTPS `vidlink.pro` movie and specific-episode paths,
without credentials or a non-default port. The native host reports “VidLink
player”. VidLink receives no `nativeStream` flag, capture cover, or VidSrc stream
claim privileges. Existing progress observation remains limited to reachable
video; no untrusted player message is used to invent progress. The provider's
own resume storage and cross-origin frames can limit resume/control behavior.

## Verification

Final verification:

- `npm run check` exited 0. Type checking, ESLint, Prettier and production
  app/phone builds passed; 226 unit tests (42 files), 164 browser tests,
  58 Direct-host tests, 910 HTTP integration checks and 37 native policy/bounds
  checks passed. The full output was inspected in
  `/tmp/bigscreen-alternative-check.log`.
- `npm run test:native` separately exited 0 with 910 HTTP integration checks
  and 37 native policy/bounds checks. A fresh native compilation emitted the
  existing CS8602 nullable warning at `NetworkDeviceControls.cs:93`; Vite
  reported its existing bundle-size warning. Neither check failed.
- `git diff --check` exited 0.
- An independent code reviewer inspected routing, provider persistence,
  resume/progress identity, native allowlisting and capture isolation and
  reported no actionable findings. The reviewer did not run additional suites.

The first URL test run failed because `webProviderUrl` was absent. The initial
persistence tests reloaded before the asynchronous save completed; waiting for
the visible save confirmation resolved the test race (5/5 passed before narrowing
the candidate list). Final coverage also exercises VidLink's Direct launch,
progress identity and lack of a stream-capture target, native URL rejection and
native capture isolation.

## Acceptance still open

Backlog item 14 tracks explicit physical TV/provider sign-off for picture,
audio, subtitles, ads/popups, cursor/remote controls, resume/start-over, returning
to the app and a representative movie/episode sample. No such check is marked
passed. The current installed TV package is unchanged.
