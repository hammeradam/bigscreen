# VidSrc independent-player proof of concept

Throwaway browser experiment based on the 2026-11-07 investigation. It captures
an observed HLS media playlist in VidSrc's page, closes that browser context,
and plays it in a separate context with standard HTML video controls and a
bundled Hls.js segment loader. No local server is needed. The `.invalid` address
is fulfilled entirely by Playwright. Provider cookies and scripts are not
transferred to the playback page. Stream URLs stay in memory.

From the repository root:

```sh
npm ci
npm ci --prefix experiments/vidsrc-poc
npx playwright install chromium
node experiments/vidsrc-poc/run.mjs
```

The default example is movie 693134. To select an episode:

```sh
node experiments/vidsrc-poc/run.mjs https://vidsrc.buzz/embed/tv/1399/1/1
```

If the provider requires interaction, press Play in the first window. Capture
waits up to 90 seconds. The provider window closes after capture; the independent
player opens, starts muted, and exposes normal play, seek, volume and fullscreen
controls. Unmute using the video controls. Close the browser to exit. The stop
button releases the HLS engine and stream resources.

For an automated attempt (provider interaction cannot be supplied):

```sh
node experiments/vidsrc-poc/run.mjs --headless
node --test experiments/vidsrc-poc/stream.test.mjs
```

The launcher reports success only after more than five seconds of playback and
at least one decoded frame. It exits nonzero on capture timeout, unsupported
playlists, fatal playback error or failure to advance. Diagnostics omit ephemeral
stream URLs. All browser resources close on failure.

## Scope

This supports the observed `.buzz/_stream` media requests and plain MPEG-TS VOD.
Relative segment addresses are made absolute. PNG-prefixed MPEG-TS segments are
normalized only after detecting three packet-sync bytes 188 bytes apart.
Encrypted streams, live playlists, fragmented MP4, byte ranges and external
tracks are rejected. It selects the first supported observed media playlist;
it does not offer quality, audio or subtitle selection. A different server,
nested iframe, access policy or expired stream may fail. No CORS bypass or
segment proxy is supplied.

This is not wired into CineSphere, installed on the TV, or validated with Samsung
AVPlay. The earlier experiment proved one stream in the interactive browser;
the launcher must independently succeed in its own browser/network session.

## When the automated browser receives HTTP 403

A fresh automated browser can be refused even when your interactive browser
plays the same title. The launcher reports this immediately. If Google Chrome
is installed, `--chrome` selects it; this is optional and does not install it.

Alternatively, open the embed in your working browser, start playback, then run
[`capture.js`](capture.js) in that page's DevTools Console. It downloads
`vidsrc-capture.json` containing the observed media playlist. Run:

```sh
node experiments/vidsrc-poc/run.mjs --capture=/absolute/path/to/vidsrc-capture.json
```

This skips the provider browser entirely and runs the independent player. Keep
that JSON private and temporary; signed segment URLs may expire. Delete it after
the experiment and do not commit it. The player still needs segment hosts to
allow cross-origin media requests.

Verification on this machine: helper tests passed (2/2); the fresh headless
Chromium provider request returned HTTP 403. Optional Chrome launch failed
because Google Chrome is not installed. Thus this launcher has not yet completed
live end-to-end playback here; the previous interactive-browser evidence is
recorded separately in the investigation report.
