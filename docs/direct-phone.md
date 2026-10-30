# CineSphere Direct: local phone controls

CineSphere Direct is a separate, experimental Tizen 9+ native-hosted edition. It runs the existing CineSphere React UI and a local HTTP server in one foreground process. The phone opens a web remote from the TV; no hosted relay, phone installation, account or computer server is required during use.

**Tested on a QE65S90F running Tizen 9.0.** LAN serving, TV-side command delivery, CineSphere rendering and VidSrc picture/cursor/pause/Back were checked on the device. See the [device validation record](reviews/2026-10-30-device-validation.md) for evidence and remaining checks. Other models, providers and real-handset sessions remain unverified.

## Build and install

Use the same .NET 6.0.428 / Samsung Tizen workload 9.0.104 toolchain as the cursor companion. The local toolchain is under ignored `.local/dotnet6`.

```sh
npm ci
npm run build:direct
```

Elsewhere, set `DIRECT_DOTNET=/path/to/dotnet`. This builds the web app, runs the native HTTP integration checks, copies the web output into the native package, and writes `artifacts/CineSphere-Direct-0.1.0-dev.tpk` with the SDK's default development signature. It never installs on or contacts a TV. Re-sign with the Samsung certificate for the selected TV, then install with the Tizen tooling. The app ID is `org.cinesphere.direct`; the launcher name is **CineSphere Direct**. The regular WGT also offers **Open CineSphere Direct** in Settings.

The Direct edition uses a separate local profile at `http://127.0.0.1:9376/app/index.html`. Existing WGT credentials, saved titles, sources and progress are not automatically migrated or deleted. You must connect TMDB again in Direct. The loopback origin/port remain stable across restarts to preserve its own IndexedDB data.

## Pair a phone

1. Open CineSphere Direct and choose **Connect phone**. It is available during first-run setup, so a phone can enter the TMDB token.
2. Connect the phone to the same trusted local network and scan the QR code. The TV must be reachable on TCP port **9376**. Guest networks or Wi-Fi client isolation may block this.
3. On the phone, enter a name and request connection. Compare the six-digit code shown on both devices, then approve using the TV remote. Closing or pressing Back rejects a pending request.
4. The phone can navigate with arrows/OK/Back, replace the selected text field, and control native playback with Play, Pause, ±10 seconds and Mute. Typing replaces text but does not submit or save it automatically.
5. Selecting Play for an external provider opens **cursor controls automatically**, without a viewing-mode menu. The Direct host reuses its WebView for the provider page across the whole screen in the same process. The paired phone switches to a touchpad and click control. Back reloads the same title’s details screen, preserving the selected season for shows. This restores the title rather than the earlier search/browse history. Controls in the top-level page and accessible same-origin frames are supported; nested cross-origin controls report that they cannot be reached. VidSrc cursor controls were verified on the selected TV. TV arrow taps move the cursor in precise six-pixel steps. Holding an arrow gradually accelerates to 18 pixels per repeat; releasing it or changing direction resets precision speed. Phone arrow buttons also use six-pixel steps, while touchpad movement stays proportional to the swipe. The pointer disappears after five seconds without cursor input; arrows, OK or the phone touchpad/click reveal it again. Routine instructions and click-status banners are hidden during playback; meaningful errors appear briefly.

Only one phone is paired at a time. Either device can disconnect. Pairing links expire after two minutes. Hiding or leaving the Direct app revokes pairing, discards unsent actions and stops provider playback; pair again when returning. Returning from provider mode without hiding retains an approved phone session.

## Local transport and pairing limits

The connection is **unencrypted local HTTP**, including any API token or URL entered from the phone. Use only trusted home networking; this is not suitable for untrusted/shared Wi-Fi. TV and phone explicitly display this limitation. No credentials are logged, sent to a relay, or included in reported TV field values. Phone text is cleared only after acceptance.

QR challenges and pending/approved bearer credentials are random and separate. TV approval is required before commands. Control requests require the approved session; tokens are never put in request URLs. TV administration and app assets are restricted to loopback. Administration requests additionally require a non-simple header and reject foreign origins; there are no permissive CORS responses. Host validation, body limits, rate limits, bounded queues/concurrency, path traversal checks and command validation limit the exposed LAN surface. Home and Exit keys remain with the platform.

These measures authenticate the remote; they do not provide transport encryption or defend against someone observing trusted-LAN traffic. A TLS/E2E version would be a separate improvement.

## Tests

```sh
npm test
npm run build
npm run test:browser
npm run test:direct
.local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj
```

The Direct browser tests start the actual HTTP server on localhost and run separate TV/phone browser contexts. They cover code comparison/approval, search and masked text entry, Back, rejection, disconnect, native playback/mute synchronization and touchpad coalescing. Host integration tests cover authorization/origin/Host checks, expiry, queue bounds, command-mode routing, revocation and malformed requests. Keep normal and Direct Playwright runs sequential because they share output directories.

For manual desktop exploration, after building:

```sh
.local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj -- --serve dist native/CineSphere.Direct/res/phone 9376
```

Open `http://127.0.0.1:9376/app/` for the TV UI. The generated pairing link points at a local interface for phone access. Desktop hosting does not exercise NUI or native taps.

## TV acceptance

Confirm the target's model/Tizen version, package signature and LAN interface selection. Verify QR scanning and phone reachability, pairing approval with the physical remote, search OK handling, input/IME behavior, native video play/pause/seek/mute, external cursor coordinate alignment and Back, hidden-app revocation/audio stop, restart persistence, port conflicts, network loss and invalid-token handling. The native-touch code retains its upstream MIT license inside the package.
