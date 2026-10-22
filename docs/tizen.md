# Tizen packaging and validation

## Initial baseline

Samsung TV web application, Tizen 6.5+, 1920 × 1080 layout. Runtime output is a self-contained classic IIFE with React bundled locally. No Node.js server is needed on the TV. Vite is only a development/build tool. The manifest uses the placeholder app identity `CineSphere.CineSphere` with package `CineSphere`; replace these consistently if your Samsung tooling requires a generated identity.

`config.xml` declares internet and remote input privileges, Samsung TV profile, landscape orientation and hardware-key events. Its external-access wildcard accommodates user-configured HTTPS sources. CSP limits API/media traffic to HTTPS and JavaScript to packaged scripts. The parent app CSP allows frames only from https://vidsrc.buzz; the provider controls its own frame content. Narrow other external access to the chosen media hosts for a release build. No application-launch or private Samsung privileges are requested.

## Build and sign

Install the official Tizen Studio tools and Samsung TV extension; create your own Samsung certificate profile for your development TV. The tooling and certificate setup depend on your host and TV. Follow the official Samsung documentation for your model.

```sh
npm ci
npm run package:tizen
```

The unsigned archive contains only the built app. Import `dist/` as a Tizen web project and sign/package it with your own certificate. With a configured CLI profile, a typical signing command is:

```sh
tizen package -t wgt -s YOUR_CERTIFICATE_PROFILE -- dist
```

Connect/install/launch only after the user has selected the TV and the certificate/identity is validated. This project includes no automatic device discovery, installation or startup changes. Installing CineSphere is independent of replacing Samsung Home; replacing Home is outside this project.

## Physical-device acceptance checklist

1. Record model, model year, firmware, Tizen version and display resolution.
2. Confirm the app starts from the normal app launcher and that the build’s classic script executes under the packaged origin.
3. Verify directional keys, OK, Return, held OK, Play/Pause, rewind/forward and root exit. Home must remain the TV’s native Home action.
4. Browse horizontally and vertically; verify cards stay inside the visible viewport and focus returns to the same title after closing details.
5. Search with only the remote; close the keyboard with Return without losing the query. Check accented input and no-result behavior.
6. Save a title and change preferences. Close/relaunch the app and verify IndexedDB persistence and source/progress recovery.
7. Enter a personal TMDB token using the native input/IME. Verify direct HTTPS requests and correctly displayed language-specific artwork/metadata.
8. Play a known supported test MP4 from an HTTPS host that allows the packaged origin. Verify pause, seek, subtitle loading, resume/start-over, app hiding and error retry.
9. Test network disconnection, invalid token, broken artwork, invalid media URL, full/denied storage and recovery. Do not show successful persistence when a transaction fails.
10. In native mode with two episode sources configured, verify Next Episode, countdown cancellation and the autoplay preference. In VidSrc mode, separately test remote input, Return while focus is inside the frame, ads/popups, fullscreen exit, page hiding and source availability. Browser playback is not TV certification.
11. Check legibility from normal viewing distance, larger text, reduced motion and screen-reader behavior where available.

Until these checks pass on the actual device, browser success is only browser evidence. DRM/HLS/DASH and Samsung AVPlay need a separate media-integration pass once the actual source is chosen.
