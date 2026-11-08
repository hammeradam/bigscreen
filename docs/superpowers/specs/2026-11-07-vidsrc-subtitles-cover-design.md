# VidSrc subtitle menu, provider cover, and stream proxy plan — design

Date: 2026-11-07. Status: implemented 2026-11-07 for subtitle capture, the
native menu and the provider cover; the segment proxy remains unimplemented.
Evidence is recorded below. Implementation plan at
[2026-11-07-vidsrc-subtitles-cover.md](../plans/2026-11-07-vidsrc-subtitles-cover.md).
This design covers the next increment of the VidSrc direct-stream integration.

## Intent

A manual TV pass confirmed that captured streams play, but exposed three gaps:

1. Some titles fail with `fragLoadError` because their segment CDN does not
   allow the app origin. This design plans a same-origin segment proxy but does
   **not** implement it yet.
2. VidSrc offers subtitles, but the native player cannot use them.
3. The VidSrc page is visible while its playlist is captured; the user wants it
   hidden behind a loading element.

## Evidence and constraints

- The failing title is *The Odyssey* (TMDB `1368337`). Its segments are signed
  `https://relay.videm.buzz/seg?…` URLs. Fetching one from the provider page
  returned HTTP 200 (2.7 MB); fetching the same URL from a loopback origin
  raised `TypeError: Failed to fetch`. This is CORS, not a codec or segment
  format failure.
- VidSrc's Subtitles menu (`#mSubs`) contains 37 language buttons for the
  tested title. Selecting one makes the player set a relative
  `api.php?a=sub&ref=…` track URL, resolved under `https://vidsrc.buzz/pl/`.
- The signed subtitle URL returns WebVTT from the provider page (70–87 KB per
  language). It cannot be fetched by curl or the native host, even with the
  page cookies, Referer and a TV user agent; it is bound to the provider
  page's browser session.
- The URL is reusable **inside** the provider page. Intercepting the `<track>`
  before it loads and fetching the URL from the page returns the VTT.
- Measured capture: generating URLs for seven languages by clicking the menu
  buttons directly took 370 ms; fetching all seven concurrently took 614 ms
  and returned 72–87 KB each. Extrapolating to all 37 is roughly 3–5 seconds
  and 2.5–3 MB of text.
- The provider is the whole Direct WebView during capture, not an iframe. The
  app document cannot overlay it; a cover must be injected into the provider
  document.

## Goals

- Capture the available subtitle languages while the provider page is alive.
- Add a native-player subtitle menu, defaulting to **Off**.
- Let the user choose a captured language and show it in the native player.
- Hide the provider UI with an opaque "Loading video…" cover and mute its
  audio from provider load until the app returns.
- Write a concrete, security-reviewed segment-proxy plan for a later change.

## Non-goals

- Building the segment proxy now.
- Fetching subtitle text on demand from a provider session that no longer
  exists.
- Remembering the chosen subtitle language across launches.
- Phone-side subtitle controls.
- Auto-enabling subtitles, including when the existing local-source preference
  is on.
- Supporting provider subtitles for titles that do not expose the menu.

## Design

### 1. Subtitle capture in the provider page

Extend `StreamCapture.Script` so that, after the playlist is validated and
before posting `stream-capture`, it attempts subtitle capture with a hard time
budget (12 seconds, and never beyond the existing 90-second capture deadline):

1. Open `#mSubs`. The live provider builds this menu lazily, so if it has no
   language buttons, click `#bSubs` (once) and wait up to 4 seconds for the
   `Loading...` row to be replaced by the language list. If the menu or its
   toggle is absent, skip subtitles.
2. Collect language buttons, excluding `Off`, `Upload` and `Loading...`. Keep
   at most 64.
3. Install a short-lived `MutationObserver` on the video element that records
   the `src` of an added `<track>`, then removes its `src` and the element.
4. For each language, click its button and wait up to 300 ms for the track
   URL. If a URL is not produced, skip that language.
5. Fetch all collected URLs concurrently from the provider page, with an
   12-second overall deadline. Keep only responses that start with `WEBVTT`
   and are at most 256 KB.
6. Post one `stream-subtitle` message per language:
   `{kind:"stream-subtitle", generation, label, text}`.
7. Post `stream-capture` last, even when subtitle capture failed or timed out.

Failure is soft: no subtitles must never block playback. The script must not
click `Off` until all language URLs are generated; it can leave the final
selection as-is because the provider document is about to be discarded.
Subtitle clicks only alter track state; the provider is muted and covered.

### 2. Host subtitle cache and protocol

`HostController` gains an in-memory `Dictionary<string, string>` of captured
subtitles, keyed by the exact menu label, plus a total-bytes counter.

- `stream-subtitle` is accepted only when the host is active, in provider
  mode, `streamCaptureEnabled`, and `documentUrl == providerUrl`; the
  generation must match. Bounds: label 1–64 Unicode code points after
  trimming, with no control characters and not `Off`/`Upload`
  case-insensitively; text starts with `WEBVTT`, ≤256 KB; at most 64 entries
  and 4 MB total. Labels are stored and displayed verbatim and JSON-escaped;
  there is no ASCII-only filter, so native and parenthesised labels survive.
  Invalid, duplicate-label and over-limit messages are dropped.
- The cache is **not** cleared by `Advance`, because returning to the app
  advances the generation. It is cleared when a provider is opened, when the
  host is disposed, and when a new capture starts.
- `stream-capture` includes the sorted available labels in its payload:
  `{launchId, base, playlist, subtitles:[label,…]}`.
- A new `subtitle-claim` message from the trusted app document carries the
  launch id and a label. When it matches the current capture and the app is
  active, the host dispatches:
  `window.dispatchEvent(new CustomEvent('cinesphere-subtitle',{detail:{label,text}}))`.
  Claims are repeatable (the user may switch Off and back), but only the app
  document may claim, and the text is never sent to a provider document.
- No subtitle text is written to the journal or persisted.

### 3. Native-player subtitle menu

`Source` gains session-only `streamId` and `subtitleLabels` fields (never
persisted). `startCaptured` carries them from the `cinesphere-stream` event.

In `Player`:

- Captured streams always initialize subtitles to **Off**, regardless of the
  local-source preference.
- The Subtitles button is enabled when there are captured labels. It opens a
  focusable modal listing `Off` plus every captured label. Local-source
  sources keep the existing single-track toggle.
- Choosing a label sends `subtitle-claim`; a `cinesphere-subtitle` listener
  for the matching label creates a Blob URL and adds a `<track kind="subtitles">`
  via React state. Choosing `Off` removes the track and revokes the Blob URL.
- Back closes only the subtitle menu and returns focus to the Subtitles
  button; it does not leave the player. This is a new modal-level Back handler
  that pre-empts the global Back-to-details action while the menu is open, and
  it is covered by a browser test. (The existing error/ended modals keep their
  current behavior.)

### 4. Provider cover

Add `StreamCapture.CoverScript`, evaluated by `HostController` only when
`streamCaptureEnabled` is true (capture-enabled VidSrc launches), on provider
page load and on each provider poll. It is never applied to Cinezo or to the
deliberate VidSrc fallback, where the user must see and drive the provider:

- Creates an opaque, full-viewport element with `pointer-events:none`,
  maximum z-index, black background, and the text "Loading video…". The text is
  intentionally the same as the app's buffering label.
- The host also raises a native full-screen black view with the same text
  before it loads a capture-enabled provider, and lowers it only when the app
  returns, the provider page errors, or 95 seconds pass. It sits above the
  WebView, so the provider's first paint and its hardware video surface are
  never visible ahead of the loader.
- Mutes every provider `<video>` on each pass so no provider audio leaks while
  the native player starts.
- Re-creates the cover if provider scripts remove it, with a bounded lifetime
  (95 seconds) and no URL or user data. The host evaluates the expiry once and
  then stops injecting the cover, so a provider fallback that outlives the
  capture returns to user-controlled video and audio.
- The capture script does not depend on pointer interaction with the page, so
  the cover does not block capture. The provider page is discarded when the
  host returns to the app.

### 5. Segment proxy — plan only

**Problem.** CDNs such as `relay.videm.buzz` reject cross-origin media fetches.
Hls.js runs in the app document, so every segment fetch is subject to CORS.

**Planned design.**

- Add a same-origin media route to the existing loopback server. The app
  rewrites captured media URLs to
  `/stream/segment?u=<base64url>&s=<hmac>&k=<launchId>`.
- The HMAC uses a per-process secret and covers the URL, launch id and an
  expiry. The host rejects unsigned, expired or mismatched requests.
- The host fetches only URLs that appeared in the captured playlist for that
  launch. It rejects non-HTTPS, IP-literal, single-label, loopback/link-local
  and port-bearing hosts, and caps the response size and duration.
- The proxy must be reachable only by the local app. Either bind the media
  route to loopback peers or require the app's per-launch token; the phone
  server stays on its current transport.
- The host sends a normal player user agent; it adds a provider Referer only
  if a specific CDN requires one, and records that decision.
- Stream bytes are passed through without buffering the whole segment; no URLs
  or media are logged.

**Testing plan (when built).** HMAC/allowlist unit tests; native HTTP tests
for unsigned, expired, foreign-host and oversized requests; a browser test
with a CORS-blocked segment host; then the *Odyssey* acceptance check on the
TV. This change is explicitly deferred.

## Bounds and security

- Subtitle capture is bounded in count, label, per-file size, total size and
  time; malformed or absent provider markup degrades to no subtitles.
- Only the trusted app document receives subtitle text. Provider documents
  cannot claim it.
- No subtitle text, stream URL or token is persisted or journaled.
- The proxy plan forbids arbitrary upstream fetches and keeps media off the
  phone-facing surface.

## Verification and acceptance

- Unit: label/text validation, host message parsing bounds, menu state logic.
- Native: generation/origin checks; cache clearing on a new provider open;
  app-only claims.
- Browser: captured stream with labels; menu opens, defaults Off, selection
  renders cues from a fake VTT, switching Off removes them, focus and Back work;
  cover element exists and mutes a provider video.
- `npm run check` must exit 0.
- Build and install without launching. Physical TV subtitle switching,
  provider hiding and audio behavior remain unsigned until the user confirms.

## Builder decisions

- The exact modal styling and focus IDs follow the existing player modal and
  remote-focus conventions.
- Subtitle labels are displayed verbatim; no language-code mapping is added.
- If fewer than one language is captured, the Subtitles button stays disabled
  for captured streams.
- The cover is implemented in the provider document rather than adding a
  second native surface.

## Implementation record — 2026-11-07

- `StreamCapture.Script` now opens the provider's lazily built subtitle menu,
  enumerates its language buttons, intercepts each generated `<track>`, fetches
  every VTT inside the provider session, and posts one `stream-subtitle` per
  language before `stream-capture`, under a 12-second budget within the
  90-second capture deadline. Failure is soft: no menu, 404s and hanging fetches
  still hand off the playlist.
- `HostController` caches subtitle text in memory only, validates labels and
  text against the stated bounds, adds the sorted labels to the handoff
  payload, and serves text only to the trusted app document on
  `subtitle-claim`. The cache is cleared when a provider opens and on dispose.
- The native player initializes captured subtitles to **Off**, opens a
  focusable menu on request, swaps the Blob track on selection, removes and
  revokes it on **Off**, and closes only the menu on Back.
- `StreamCapture.CoverScript` is evaluated on provider load and every provider
  poll only when `streamCaptureEnabled`; it mutes provider video and expires
  after 95 seconds. Expiry is evaluated once and then the host stops injecting
  the cover, so a provider fallback that outlives the capture returns to
  user-controlled video and audio.
- Automated verification: `npm run check` exited 0 — 222 unit tests, 158
  browser tests, 58 Direct-host tests, 893 Direct HTTP integration checks and
  29 native policy/bounds checks. Review fixes added a native check that the
  expired cover is not re-evaluated, and the browser test now switches
  English → Português (one replaced Blob track, first URL revoked) and returns
  to **Off** (track removed, second URL revoked).
- Signed build `70fc7a55a3328516` was built with `build:tv --no-deploy` and
  installed with `tizen install -t QE65S90FATXXH`; the app was not launched.
- Follow-up fix: the live provider builds `#mSubs` lazily, so the capture script
  now clicks `#bSubs` and waits for the language list before enumerating.
  Verification: 222 unit, 159 browser, 58 Direct-host, 893 Direct HTTP
  integration and 29 native checks; signed build `ca5b7cbc23c3c4aa` installed
  with `tizen install` and not launched.
- Follow-up fix: the DOM cover is injected only after the provider page loads,
  so the provider's first paint could escape it. `HostController` now raises a
  native black `Loading video…` view before `surface.Load` for capture-enabled
  launches and lowers it on return, page error or the 95-second expiry.
  Verification: 222 unit, 159 browser, 58 Direct-host, 900 Direct HTTP
  integration and 29 native checks; signed build `51f73b4a4de72d9e` installed
  with `tizen install` and not launched.
  `sdb shell` produced no output on this TV, so the absence of a running
  process could not be confirmed remotely; no launch command was run.
- Physical subtitle switching, provider hiding and audio, and *The Odyssey*
  behind the unimplemented segment proxy remain unsigned.
