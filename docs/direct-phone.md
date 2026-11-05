# CineSphere Direct: local phone controls

CineSphere Direct is a separate, experimental Tizen 9+ native-hosted edition. It runs the existing CineSphere React UI and a local HTTP server in one foreground process. The phone opens a web remote from the TV; no hosted relay, phone installation, account or computer server is required during use.

**Tested on a QE65S90F running Tizen 9.0.** LAN serving, TV-side command delivery, CineSphere rendering and VidSrc picture/cursor/pause/Back were checked on the device. A real-handset session, including provider card, Next, reconnect and browse/cast, was signed off on 2026-11-04. See the [device validation record](reviews/2026-10-30-device-validation.md) for evidence. Other models and providers remain unverified.

Possible phone-companion additions are catalogued separately in [Direct phone companion ideas](direct-phone-ideas.md). That list is a backlog, not committed scope.

## Build and install

Use the .NET 6.0.428 / Samsung Tizen workload 9.0.104 toolchain. The local toolchain is under ignored `.local/dotnet6`.

```sh
npm ci
npm run build:direct
```

Elsewhere, set `DIRECT_DOTNET=/path/to/dotnet`. This builds the web app, runs the native HTTP integration checks, copies the web output into the native package, records `build-manifest.json`, and writes the unsigned development package `artifacts/CineSphere-Direct-0.1.0-dev.tpk` with the SDK's default development signature. It never installs on or contacts a TV. Re-sign with the Samsung certificate for the selected TV, then install with the Tizen tooling. For a full run — both web bundles, native checks, build identity, signing with `bigscreen`, installing over the existing app, launching, checking startup health and verifying the served build ID — use `npm run build:tv`; `tizen` and `sdb` must be on `PATH`, or set `TIZEN_CLI` and `SDB_CLI`. Signing preserves the previous signed package in `artifacts/rollback/`, and `node scripts/release.mjs check-signed` refuses unsigned or `-dev.tpk` packages. Record physical acceptance with the [TV acceptance checklist](acceptance.md). The app ID is `org.cinesphere.direct`; the launcher name is **CineSphere Direct**. It is the only installable edition; the former WGT edition was removed on 2026-11-01.

The Direct edition uses a separate local profile at `http://127.0.0.1:9376/app/index.html`. Credentials, saved titles, sources and progress from any previous installation are not automatically migrated or deleted. You must connect TMDB again in Direct. The loopback origin/port remain stable across restarts to preserve its own IndexedDB data.

## Pair a phone

1. Open CineSphere Direct and choose **Connect phone**. It is available during first-run setup, so a phone can enter the TMDB token.
2. Connect the phone to the same trusted local network and scan the QR code. The TV must be reachable on TCP port **9376**. Guest networks or Wi-Fi client isolation may block this.
3. On the phone, enter a name and request connection. Compare the six-digit code shown on both devices, then approve using the TV remote. Closing or pressing Back rejects a pending request.
4. The phone can navigate with arrows/OK/Back, type into the selected text field as you type, move between fields with **Previous field** / **Next field**, submit the active field with **Submit** or the keyboard's Enter key, and control playback with Play, Pause, ±10 seconds, Mute and a position scrubber whenever the TV reports a player. Typing sends coalesced insert and backspace commands instead of replacing the whole value; **Replace field text** remains as a recovery action after a connection problem. Masked fields stay one-way: the phone receives only field labels and types, never the TV's values. Below the now-playing card, **TV controls** adjust the TV's own volume with **Volume −**, **Mute/Unmute** and **Volume +** through the Tizen audio service, so they work in app and provider mode. Mute is emulated with the last audible level because the platform volume API has no separate mute state. **Turn off TV** asks for a second confirmation and then calls the native power API; if the platform refuses or the model exposes no power control, the phone shows a readable error instead of hiding the whole remote. Hold an arrow to repeat it. Use the **Buttons / Touchpad** switch above the directional pad: touchpad mode replaces the pad with a swipe surface where each swipe step sends an arrow key and a tap sends OK. On that surface, an edge swipe sends Back, a two-finger horizontal swipe seeks ±10 seconds, and a two-finger tap toggles play/pause. The edge swipe applies while the TV is showing the app; the two-finger gestures also apply during provider playback. The header shows **Live** while the state stream is connected; with the polling fallback it shows the latest state round-trip time. The choice is kept for the phone session and can be changed at any time.
5. The phone also has a **Browse** view next to the remote. Search the TV catalog or pick a popular title, open it, choose a season and episode, and use **Play on TV** or **Open on TV**. Play starts the title; for shows it resumes the in-progress or next unwatched episode from the TV's progress, and watched episodes are marked. Open shows the title's details on the TV. Casting works while the TV is on the app; while a provider is open the actions are disabled until the TV returns to CineSphere. The catalog proxy runs on the TV with its stored TMDB token; the token and field values never reach the phone, the host keeps the token in memory only, and it accepts the token only from the app page, never from a provider page.
6. Selecting Play for an external provider opens **cursor controls automatically**, without a viewing-mode menu. The Direct host reuses its WebView for the provider page across the whole screen in the same process. The paired phone switches to a provider cursor touchpad and click control: a tap clicks at the cursor, while a drag or hold only moves it, and the Click button remains. The Buttons/Touchpad switch can hide the directional pad there while the cursor touchpad stays available. Back reloads the same title’s details screen, preserving the selected season for shows. This restores the title rather than the earlier search/browse history. Controls in the top-level page and accessible same-origin frames are supported; nested cross-origin controls cannot be reached, and a tap there produces no feedback. During provider playback the phone also shows the playback controls when the page exposes a top-level video: the scrubber, ±10 seconds, Play/Pause and Mute act on that video, and the two-finger horizontal swipe seeks. A provider that plays inside a cross-origin frame exposes no playback state, so those controls stay hidden. VidSrc cursor controls were verified on the selected TV. TV arrow taps move the cursor in precise six-pixel steps. Holding an arrow keeps precision speed for 250 ms, then ramps to 48 pixels per repeat over the next second; releasing it or changing direction resets precision speed. Phone arrow buttons also use six-pixel steps, while touchpad movement stays proportional to the swipe. The pointer disappears after five seconds without cursor input; arrows, OK or the phone touchpad/click reveal it again. Routine instructions and click-status banners are hidden during playback; meaningful errors appear briefly.

Only one phone is remembered at a time. Either device can forget it: Disconnect on the phone, or **Forget phone** in TV Settings. Pairing links expire after two minutes. A remembered pairing reconnects silently for 30 days after its last use, across tab closes and TV app restarts, and using it slides the expiry forward. Hiding or leaving the Direct app keeps the remembered phone but rejects pending pairing, discards unsent actions and queued launches, and stops provider playback; the phone shows that the TV is paused and keeps retrying. Clearing the app's data or the phone's browser storage forgets the pairing. The connection stays unencrypted local HTTP: anyone on the same trusted network who holds the remembered token can control the TV while the app runs.

## Now-playing card and Next episode

While something is playing, the phone shows a now-playing card above the playback controls: the poster, the title, the season and episode with the episode title for shows, and a thin progress bar from the position the TV already reports. The phone fetches the poster from `image.tmdb.org` over the internet; the TV sends only the image URL, so the card appears without a poster if the phone cannot reach TMDB.

The card covers both playback paths. In provider playback (VidSrc) the app publishes display metadata to the host immediately before it opens the provider, bound to that exact launch; the host keeps it for as long as the provider page is open and the app is not running. A launch without matching metadata — Cinezo publishes none — gets no card. In native playback the app publishes the card from the player state while the player is mounted.

**Next episode** appears on the card when a following episode exists and the phone is connected. In provider playback, Next briefly returns the TV to CineSphere: the host loads the app with a one-time next marker, the app resolves the episode from the catalog, starts it in VidSrc and reopens the provider automatically. The phone shows "Starting next episode…" during this, and the brief app screen is expected. In native playback, Next uses the same saved next-episode source as the TV's own next action; if the following episode has no saved source, Next is not offered. Next skips episodes with a future air date and is not offered when the season episode data is not cached.

At the last episode of the last known season, or when the title's season data has no following episode, the card has no Next button and no command is sent. Movies show no season line and never show Next. The card is hidden when nothing is playing, and Next is hidden while the phone is disconnected.

Only display fields are added to the phone state: title, poster URL, title type, season and episode numbers, episode title and whether a next episode exists. Text-field values, credentials and the session token are unchanged, as is the unencrypted-local-HTTP limitation below.

## Local transport and pairing limits

The connection is **unencrypted local HTTP**, including any API token or URL entered from the phone. Use only trusted home networking; this is not suitable for untrusted/shared Wi-Fi. TV and phone explicitly display this limitation. No credentials are logged, sent to a relay, or included in reported TV field values. Phone text is cleared only after acceptance.

While connected, the phone keeps one authenticated `GET /api/events` request open and receives a full state snapshot on each change. The stream uses the normal `Authorization` header, so the bearer never appears in a URL or log. The host writes a `ping` after 15 idle seconds and ends the stream with `revoked` when the phone is forgotten, replaced, or the TV app shuts down. Writes wait for the phone, so a slow client applies backpressure and the next snapshot is always the newest one. If the endpoint is missing — an older host or a test mock — the phone falls back to polling `/api/state` every 800 ms while connected and 2.5 s while disconnected. Reconnects use exponential backoff and pause while the tab is hidden.

QR challenges and pending/approved bearer credentials are random and separate. TV approval is required before commands. Control requests require the approved session; tokens are never put in request URLs. The host re-enumerates LAN interfaces for every new pairing and refreshes its cached address and Host allowlist every 30 seconds, so a DHCP renewal or interface change updates the QR and still accepts the TV's new address without restarting the app. TV administration and app assets are restricted to loopback. Administration requests additionally require a non-simple header and reject foreign origins; there are no permissive CORS responses. Host validation, body limits, rate limits, bounded queues/concurrency, path traversal checks and command validation limit the exposed LAN surface. Home and Exit keys remain with the platform.

These measures authenticate the remote; they do not provide transport encryption or defend against someone observing trusted-LAN traffic. A TLS/E2E version would be a separate improvement.

## Tests

```sh
npm test
npm run build
npm run test:browser
npm run test:direct
.local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj
```

The Direct browser tests start the actual HTTP server on localhost and run separate TV/phone browser contexts. They cover code comparison/approval, live search typing and field navigation, masked text entry, Back, rejection, disconnect, native playback/mute synchronization, provider touchpad coalescing, switching between button and swipe-touchpad navigation, and a TV-side state change arriving over `/api/events` while `/api/state` polling is blocked. Host integration tests cover authorization/origin/Host checks, expiry, queue bounds, command-mode routing, revocation, malformed requests, and the event stream's auth, initial state, app/provider pushes, and revoke shutdown. Keep normal and Direct Playwright runs sequential because they share output directories.

For manual desktop exploration, after `npm run build && npm run build:phone`:

```sh
.local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj -- --serve dist dist-phone 9376
```

Open `http://127.0.0.1:9376/app/` for the TV UI. The phone page is the React app in `src/phone`, built to `dist-phone`; its protocol types are shared with the TV app through `src/platform/directProtocol.ts`. The generated pairing link points at a local interface for phone access. Desktop hosting does not exercise NUI or native taps.

## TV acceptance

### Inspecting an unresponsive app

The loopback-only `GET /tv/status` endpoint (with `X-CineSphere-TV: 1`) includes a `health` snapshot. `nativeTickAgeMs` tracks the native UI timer, `appHeartbeatAgeMs` tracks valid app-state submissions, and `keysReceived` / `lastAcknowledgedKey` compare native app-key dispatches with completed WebView evaluations. Ages are milliseconds on the server's clock; `null` means no sample yet. `active: false` indicates suspension rather than a confirmed freeze. These values contain no input text, tokens or page content.

Capture the status while the freeze is still present, before restarting. A responsive HTTP endpoint alone does not prove the native UI or renderer is healthy: the listener runs separately. A fresh native tick with stale app submissions and an unacknowledged key narrows the failure to the WebView/JavaScript/input path. A stale native tick points to the native UI loop or suspension; a stale app submission alone can also indicate a polling/network failure. These signals narrow the investigation; they do not establish a crash cause. Samples reset when the native app restarts, and desktop tests cannot validate the NUI callback path.

`GET /tv/diagnostics` uses the same loopback/header restriction and reports a persistent record from the previous run plus the current run. Up to 32 health/memory samples and 32 controlled lifecycle/input-stage events are retained. A background writer samples every two seconds and atomically replaces a file capped at 128 KiB in the app's data directory. Previous records never nest. `writeError` reports a persistence failure; fatal and termination writes wait no longer than 250 ms and are best-effort. An abrupt kill can lose the last two seconds, or more if writing was delayed. Resident memory covers the native app process, not separate renderer processes. A stopped record alone cannot distinguish a native crash, system kill, power loss or memory eviction. Page content, field values, tokens and provider URLs are excluded from this record.

Confirm the target's model/Tizen version, package signature and LAN interface selection. The handset and TV checks were signed off on 2026-11-04; repeat them for a new target TV or model. Verify QR scanning and phone reachability, pairing approval with the physical remote, search OK handling, input/IME behavior, native video play/pause/seek/mute, external cursor coordinate alignment and Back, hidden-app revocation/audio stop, restart persistence, port conflicts, network loss and invalid-token handling.
