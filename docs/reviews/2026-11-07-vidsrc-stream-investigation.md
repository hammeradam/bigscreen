# VidSrc stream investigation — 2026-11-07

## Outcome

A direct-stream handoff is technically feasible for the tested VidSrc.buzz
movie. A separate blank browser page played a captured HLS media playlist with
an independent video element and Hls.js, without a VidSrc iframe. This is a
browser proof of concept, not a shipped integration or provider/TV acceptance.
No application runtime code was changed. No physical checks are marked passed.

The user reopened the previously excluded extraction investigation. Research
is complete for this example; production integration remains backlog item 11.

## Experiments and evidence

1. `curl -L --max-time 25 -sS -D /tmp/bigscreen-vidsrc-headers.txt https://vidsrc.buzz/embed/movie/693134 -o /tmp/bigscreen-vidsrc-embed.html`
   exited 0 but returned HTTP 403 and a 301-byte HTML error page. Curl did not
   use `--fail`, so its exit code does not indicate provider success.
   Python urllib probes of the .buzz homepage, .sh embed and .pk embed/provider
   listing also returned HTTP 403. This did not establish browser availability.
2. `preview_open` loaded the configured .buzz movie in the normal browser.
   `preview_evaluate` found a top-level video with a blob URL, readyState 4,
   duration 9947.02000000017 seconds, and no nested iframe in this example.
3. Resource Timing contained same-origin `/_stream?id=…` URLs. Fetching the
   observed master and media playlists returned HTTP 200, application/x-mpegurl,
   and valid EXTM3U content. The master pointed to a relative media playlist.
   The selected rendition declared 1148x480, H.264 and AAC. Runtime video width
   was 1149 and height 480. This result does not establish HD availability.
4. Fetching the master with credentials omitted and no referrer still returned
   HTTP 200 and EXTM3U in the provider page. A cross-origin fetch from a blank
   page failed with TypeError: Failed to fetch. No allow-origin header was
   observed on the same-origin response. This is consistent with a CORS
   restriction; it does not prove every network/session can reuse the URL.
5. A plain independent Hls.js attempt failed with fatal internalException.
   Direct assignment to video.src failed with MediaError code 4 despite a
   native HLS capability response of "maybe". Those failures alone do not
   isolate their root causes.
6. Inspection of the delivered player code revealed segment preprocessing:
   some segment bodies have a PNG prefix followed by MPEG-TS packets. An
   independent Hls.js loader that removes that prefix at three consecutive
   188-byte TS sync positions, with worker use disabled, successfully started
   the extracted full playlist. Later observation: 9.171055 seconds, 217 decoded
   frames, paused false, width 1149, height 480.
7. For a separate-origin proof, the first three media segments were transferred
   as playlist text to a new blank tab and supplied through a blob URL with an
   ENDLIST marker. The blank page loaded Hls.js 1.4.12, created its own detached
   video and the segment loader; it contained no provider iframe or player UI.
   Result: duration 30.03, readyState 4, play() resolved, origin null. Later
   observation: 11.379713 seconds, 271 frames, 1149x480. Seeking completed at
   20.000213 seconds with no media error. Only a 30-second independent-origin
   sample was exercised, not an entire movie.

The browser tests used `preview_evaluate` promises with bounded 5/15-second
failure timers. Ephemeral stream IDs, signed segment addresses and provider
bootstrap tokens are intentionally not saved as permanent sources.

## Integration path

Capture actual playlist requests within the existing trusted native-host
navigation session, rather than reading video.currentSrc (a blob URL) or
assuming an m3u8 filename. Fetch and validate manifests in the provider origin,
then transfer bounded playlist data to the app using a navigation-generation-
bound host message. Resolve all relative child-manifest and media URIs against
their original response URLs before rewriting or transferring them. The tested
media playlist already used absolute segment URLs.

Use a bundled HLS implementation for the app's video element, with narrowly
scoped segment preprocessing where the validated PNG/TS layout requires it.
The successful independent-origin experiment fetched segments directly; a
segment proxy was not needed for this sample. Other sources may require one,
so do not promise universal native handoff. The existing native-player UI is an
HTML video wrapper, not Samsung AVPlay. Neither a bare video.src assignment nor
AVPlay compatibility was established by these experiments.

Production work must handle title/session ownership, cancellation, bounded
payloads, URL validation, dynamic/expiring sources, HLS variants/audio/subtitles,
CSP/connect/media policy, cleanup, resume, and fallback to the provider when
handoff is unsupported. Do not persist ephemeral stream URLs as durable sources.
The current one-WebView host navigates away from the provider when returning to
the app, so obtain the required manifest data before that navigation. Blob URLs
must be created in the destination document, not copied between documents.

## Limits and acceptance

Only one movie/server combination was exercised. Nested cross-origin fallback,
TV episodes, other servers, source expiration, extended playback and TV codec
support remain unverified. Physical Samsung and provider acceptance require
explicit user sign-off. There is no production extractor or TV installation in
this change.

Public documentation at https://vidsrc.sh/vidsrc/docs/ describes embeds and
player messages; it does not establish the observed .buzz internal stream route
as a stable public API. Similarly named .pk services are not assumed to be
interchangeable with the configured provider.

## Runnable experimental PoC

The follow-up user request produced `experiments/vidsrc-poc`. Its launcher
captures an observed media playlist, closes the provider context, and opens a
fresh-context player using local bundled Hls.js 1.4.12. An optional manual
DevTools export and `--capture=path` import support an already-working browser.
The experiment does not change the production app.

Verification commands:

- `npm install --prefix experiments/vidsrc-poc --ignore-scripts`: exited 0,
  installed one package, audit reported zero vulnerabilities.
- `node --test experiments/vidsrc-poc/stream.test.mjs`: exited 0, 2 tests passed.
- `node --check experiments/vidsrc-poc/run.mjs` and
  `node --check experiments/vidsrc-poc/capture.js`: exited 0.
- `node experiments/vidsrc-poc/run.mjs --headless`: exited 1; final version
  reports HTTP 403 immediately. The earlier attempt timed out without a source.
- `node experiments/vidsrc-poc/run.mjs --headless --chrome`: exited 1; Google
  Chrome is not installed at the expected application path.
- `git diff --check`: exited 0.

Live playback of the new launcher and the manual export/import route remain
unverified. Prior interactive-browser playback is evidence for the technique,
not a passing test of these new files. TV/provider acceptance remains pending.

## Production integration — 2026-11-07

The handoff is now integrated into the Direct TV app behind a
`nativeStream=1` launch flag. The provider document observes its own `/_stream`
media playlist, validates it, and posts a generation-bound `stream-capture`
message. The native host accepts only an active, opted-in VidSrc provider
document, returns to the app with `streamReturn=1`, and delivers the playlist
once to a trusted app document after a `stream-claim`. The app validates the
playlist again, resolves relative URLs against the observed response URL,
rejects keys/maps/byte ranges/media groups and non-public addresses, and plays
the result through the existing player with bundled Hls.js 1.4.12. The custom
loader strips the PNG prefix from wrapped MPEG-TS segments. If handoff or HLS
playback fails, the player offers `Open VidSrc`, which relaunches the provider
without the flag and without recapturing once.

Automated verification:

- `npm run check:types`, `npm run lint`, `npm run check:format`: exited 0.
- `npm test`: exited 0, 221 tests.
- `npm run test:browser -- --output=/tmp/bigscreen-stream-browser`: exited 0,
  151 tests, including the new handoff and fallback cases.
- `npm run test:direct`: exited 0, 58 tests; the build portions also exited 0.
- `npm run test:native`: exited 0, 878 Direct HTTP integration checks and 29
  native policy/bounds checks.
- `TIZEN_CLI=… SDB_CLI=… npm run build:tv -- --connect 192.168.1.87:26101
--device QE65S90FATXXH`: exited 0, installed and launched successfully;
  startup health reported native tick age 1 ms and app heartbeat age 40 ms, and
  the installed build was verified as `bb11e7e38bf32967`. The user asked that
  the app not be launched, so the running instance was terminated.

Physical playback through the handoff on the Samsung TV, provider fallback on
the device, resume accuracy and source expiry remain unverified. No physical or
provider acceptance check is marked passed.

## Manual TV feedback fixes — 2026-11-07

A manual pass on the installed build played most captured titles. Two issues
were reported: one title errored, and the remote could not seek because the
progress timeline was a non-focusable element.

The timeline is now a focusable `player-timeline` slider with an accessible
value. From the play button, Down focuses the bar; Left and Right seek by ten
seconds and stop propagation so focus stays on the bar. The bar also draws a
focus outline. The general ±10 second buttons and phone seek commands are
unchanged.

HLS fatal errors now name the failing stage and HTTP status instead of using a
single generic string, so the failing title can be diagnosed on retry:
`manifestLoadError`/`levelLoadError` for the playlist, `fragLoadError`/`key*`
for segments, `buffer*` for format or append failures, `*TimeOut` for timeouts,
and the raw detail code for anything else. No stream address is included.

Verification:

- Failing test first: `npx playwright test tests/browser/cleaner-viewing.spec.ts
-g "timeline is focusable"` failed because `player-timeline` did not exist.
- After the change, `tests/browser/cleaner-viewing.spec.ts` passed 4 tests.
  The test fixture now serves byte ranges so its video is seekable.
- `npx vitest run tests/stream-handoff.test.ts`: 4 tests passed, including the
  new failure-message mapping.
- `npm run check` exited 0: 222 unit tests, 152 browser tests, 58 Direct-host
  tests, 878 Direct HTTP integration checks and 29 native policy/bounds checks.
- `git diff --check` exited 0.
- The signed package was rebuilt with `npm run build:tv -- --no-deploy` and
  installed with `tizen install -n … -t QE65S90FATXXH`; it was not launched.

The one-title error remains undiagnosed because the original build only showed
a generic message. Retry that title on the new build and read the stage name in
the dialog. Physical remote seeking and provider acceptance remain unsigned.

## Subtitle capture and provider cover — 2026-11-07

Subtitles are now captured while the provider page is alive. The injected
capture script opens the provider's subtitle menu (`#bSubs`), which the live
page builds lazily, waits for its language buttons to replace the loading row,
clicks each one, intercepts the short-lived `<track>` URL through a
`MutationObserver`, fetches every VTT from inside the provider session, and
posts one `stream-subtitle` message per language before `stream-capture`. The
subtitle budget is 12 seconds inside the existing 90-second capture deadline;
absent menus, 404s and hanging fetches never block the playlist handoff.

The native host keeps the text in memory only. It accepts `stream-subtitle`
only from an active, opted-in VidSrc provider document at the matching
generation, validates labels (1–64 code points, no control characters, not
`Off`/`Upload`) and text (`WEBVTT`, 256 KB per track, 4 MB total, at most 64
labels), adds the sorted labels to the handoff payload, and serves a claimed
track only to the trusted app document. The cache is cleared when a provider
opens and on dispose, and nothing is journaled or persisted.

The app opens a focusable subtitle menu for captured streams, always starts
**Off** regardless of the local-source preference, claims a language on demand,
plays the returned VTT as a Blob track, and removes and revokes the track on
**Off**. Back closes only the menu and returns focus to the Subtitles button.

A cover script is injected into capture-enabled VidSrc pages on load and on
every provider poll. It draws an opaque "Loading video…" layer, mutes provider
video, recreates itself if removed, and expires after 95 seconds. Expiry is
evaluated once, after which the host stops injecting the cover so a provider
fallback keeps user-controlled video and audio. Cinezo and the deliberate VidSrc
fallback are never covered. The segment proxy remains plan-only.

Verification:

- `npm run check` exited 0: 222 unit tests, 158 browser tests, 58 Direct-host
  tests, 893 Direct HTTP integration checks and 29 native policy/bounds checks.
  A first browser pass hit an unrelated focus flake in
  `ui-refinement.spec.ts:268`; that spec passed in isolation and the full
  browser suite then passed 158/158.
- New coverage: script extraction and running the capture script against a fake
  provider (language capture, no menu, 404, hung fetch, cover lifecycle);
  host claims (provider-document denial, wrong launch, repeats, reopen clearing,
  64-label bound); one-shot cover expiry; browser menu (default Off, claim, cue,
  switch English → Português with the first Blob URL revoked, Off with the
  second URL revoked, Back focus).
- `build:tv --no-deploy` exited 0; signed build `70fc7a55a3328516` was
  installed with `tizen install -t QE65S90FATXXH` and not launched. `sdb shell`
  produced no output, so no remote process check was possible; no launch
  command was run.
- `git diff --check` exited 0.

Physical subtitle switching, provider hiding and audio behavior, and the
*Odyssey* title that needs the deferred proxy remain unsigned.

## Subtitle loading fix — 2026-11-07

A TV report said subtitles did not load. Reproduction against the live provider
page found the root cause: VidSrc renders `#mSubs` lazily. On load the container
exists with **zero** buttons; its language list is built only when `#bSubs` is
clicked (and briefly shows a `Loading...` row while `api.php?a=subs` resolves).
The capture script only read `#mSubs`, saw no languages, and handed off zero
labels, so the native Subtitles button stayed disabled. The original fake
provider pre-filled the menu, so the automated tests never exercised this.

A Playwright probe of the real embed page showed 0 menu buttons before clicking
`#bSubs` and 39 after (Upload, Off and 37 languages), with labels such as
`English`, `Portuguese (BR)` and `Chinese (simplified)`.

Fix: `captureSubtitles` now opens the menu through `#bSubs` when it has no
language buttons, polls up to 4 seconds for the language list to replace the
loading row, skips `Off`/`Upload`/`Loading...`, reads the `.n1` label span, and
then proceeds as before. Failure, absence and timeouts still resolve without
blocking the playlist handoff.

Verification:

- Failing test first: `tests/browser/stream-capture-script.spec.ts` gained a
  lazy-menu provider; it failed because zero subtitles were posted.
- After the fix that spec passed 6 tests and the subtitle menu spec passed 1.
- Live-page probe with the fixed script: 35 `stream-subtitle` messages with real
  `WEBVTT` text (English 70,809 bytes, Arabic 84,940, Spanish 82,396), then
  `stream-capture`, no `<track>` elements left behind and no page errors.
- `npm run test:native`: 893 Direct HTTP integration checks and 29 native
  policy/bounds checks passed.
- `npm run check` exited 0: 222 unit tests, 159 browser tests, 58 Direct-host
  tests, 893 Direct HTTP integration checks and 29 native policy/bounds checks.
- Signed build `ca5b7cbc23c3c4aa` was built with `build:tv --no-deploy` and
  installed with `tizen install -t QE65S90FATXXH`; the app was not launched.

Physical subtitle display on the TV still needs user confirmation.

## Provider cover flash fix — 2026-11-07

A TV report said the provider was visible before the loader. The DOM cover is
injected only after `PageLoadFinished`, which is after the provider's first
paint, and the host enables hardware video and reloads the page, giving it a
second chance to paint. The page-owned cover therefore cannot be the first
thing on screen.

Fix: for capture-enabled launches, `HostController` raises a native
full-screen black view labelled `Loading video…` **before** `surface.Load(url)`.
It is a NUI sibling above the WebView, so it also hides the provider's hardware
video surface. It is lowered when the app returns, when the provider page
errors, or after the 95-second cover lifetime, whichever comes first. The page
script still mutes provider video and manages its own cover; Cinezo and the
deliberate VidSrc fallback never show the native cover.

Verification:

- Native checks: the cover is raised before the provider load, stays during the
  session, and is lowered on return, page error and 95-second expiry; Cinezo and
  the non-capturing VidSrc fallback never raise it.
- `npm run test:native`: 900 Direct HTTP integration checks and 29 native
  policy/bounds checks passed.
- `npm run check` exited 0: 222 unit tests, 159 browser tests, 58 Direct-host
  tests, 900 Direct HTTP integration checks and 29 native policy/bounds checks.
- `build:tv --no-deploy` exited 0; signed build `51f73b4a4de72d9e` was installed
  with `tizen install -t QE65S90FATXXH` and not launched.

The visual result on the TV still needs user confirmation.
