# CineSphere for Samsung Tizen

A React + TypeScript TV app based on the CineSphere designs in `output/cinesphere`. No application backend. All personal state lives in IndexedDB on the device.

## GitHub automation

The Quality workflow runs on pushes to `main`, pull requests, and manual
requests. It installs Node 26.5.0, npm 11.17.0, .NET 6 and Chromium, then runs
`npm run check:turbo`, `npm run check -- --summarize`, and the warm-cache audit.
This covers types, lint, formatting, unit tests, native host checks, browser
behavior, production smoke tests and Direct phone/browser integration.
Successful runs publish the web and phone bundles; cache evidence and failure
diagnostics are retained for 14 days. Superseded runs on the same ref cancel.
These workflows do not build signed TV packages or deploy to a TV.

Dependabot opens weekly updates for root npm dependencies and GitHub Actions.
CI uses read-only repository permissions and requires no application secrets.

## GitHub releases

Update the version in `package.json` and `package-lock.json`, then tag the
release commit on `main` with the matching stable version (for example
`git tag -a v0.1.0 -m v0.1.0 && git push origin v0.1.0`). The Release
workflow tests and builds the web and phone bundles and the Tizen development
package. It publishes the two ZIPs, the `-dev.tpk`, SHA-256 checksums for all
three assets, and generated release notes. Run Release manually in Actions to
build the same downloadable artifacts without publishing a release.

The `-dev.tpk` uses the SDK's development signature. Re-sign it with a Samsung
certificate profile for your TV before installing it. See the
[TV signing instructions](#update-cinesphere-direct-on-the-tv).

## Run locally

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:5173. Use arrow keys, Enter and Escape, or click. The interface uses a 1920 × 1080 design canvas that scales to fit the browser or TV. Scrollable shelves and pages follow remote focus.

## What works in this first implementation

- Home, movie and television browsing, title details, seasons and episodes, search with direct text input and a remote-operated alphabetic keyboard, My List and settings.
- Movies and TV browsing include full-catalog genre filters and Popular, Newest, Oldest and Highest rated sorting. Genre choices scroll horizontally with remote focus. Focusing a card in the second-to-last row automatically loads the next page without moving selection. The More titles button remains available; manual loading focuses the first new title, and focus that reaches More titles while a page is loading continues at the first loaded title instead of staying on the button below the new rows. Failed pagination retries the same page. All browsing requires a configured TMDB connection.
- Back from a title restores search text and keyboard state, browse filters and sorting, loaded pages, scroll positions and the focused card without repeating catalog requests. This lasts within the current navigation history; selecting a navigation tab or changing the connection/language starts fresh.
- First-run onboarding guides you through obtaining a TMDB API Read Access Token, checks it directly with TMDB, and saves it on this device. There is no bundled movie catalog. Existing connections skip setup; disconnecting returns to setup.
- Direct TMDB requests power catalog, search, details, recommendations and episodes. Use your **API Read Access Token**, not the shorter v3 API key. Connection changes are validated before saving. Responses are cached in IndexedDB for 30 minutes, with stale-cache fallback after network errors.
- IndexedDB stores settings, saved titles, per-episode media sources and viewing progress. No localStorage or backend is used. The app has one local profile.
- External web-player modes: Cinezo and VidSrc open a movie/episode page without a stream URL prompt. Both share loading/slow-load status, Reload, Use native player and Watch fullscreen. In Direct, VidSrc opens full-screen in cursor mode, so the TV remote and paired phone can move the pointer, click, and control a top-level video; Cinezo remains a display-only frame. In the retained WGT rollback build both are display-only: CineSphere retains remote focus, Back/OK reveals controls, and the next Back returns to Details. Hiding the app removes the iframe and returning requires manual reload. Third-party players manage their own playback and ads; availability and timestamp sync remain unverified. These providers may require interaction or ignore autoplay preferences.

- Native HTML video playback from a user-supplied HTTPS source. Choose Native player in Settings, or Use native player from the external-player toolbar. The first Play opens the source editor for an HTTPS video URL and optional WebVTT subtitle URL. Subsequent Play and Continue Watching launch a saved valid source directly; Continue Watching uses native playback regardless of the preferred provider. Edit source in the player, or Playback options on Details when native progress exists, opens the editor with Start over. Missing or invalid saved sources open the editor. Supports pause, mute, subtitles, ten-second seek, resume, start over, playback errors and replay.
- OpenSubtitles in Direct native playback: Subtitles → Find on OpenSubtitles is available alongside supplied tracks, including when none are supplied. Choose a language, search the current movie/episode and select a result. Add your API key and optional account under OpenSubtitles setup. Credentials remain in native private storage. Subtitle selections are saved per title and downloaded OpenSubtitles tracks can be restored for the same playback; failed restoration leaves a visible recovery message. See [setup and verification](docs/reviews/2026-11-14-opensubtitles.md).
- Continue Watching includes Manage, per-entry Remove and Undo for the latest removal. Removal clears that entry’s resume progress while retaining saved video sources; changes persist on this device.
- Series details restore the last season, continue unfinished episodes, and find the next unwatched episode across seasons. Empty or unavailable episode lists cannot start playback. External players continue an episode without promising timestamp resume.
- Mark movies watched or unwatched in Details. Episode cards show playback progress without a separate watched button. Continue Watching management also supports Mark as watched with Undo. Completion uses a threshold of up to 15 seconds or 5% for short videos.
- Newly connected devices get a two-step playback guide before their first Play. Choose a provider, review its controls and open it for a real test. Settings has one direct player selector. Existing installations retain their player choice.
- Offline and TMDB failures offer connection retry and Settings. Reconnection refreshes active catalog views; rejected credentials remain saved for correction.
- Native playback hides title, controls and timeline after three idle seconds. Arrows/OK reveal controls first; media keys act immediately. Pause, buffering and playback prompts keep controls visible. Back returns to Details.
- Native-player next-episode prompt and optional countdown when the next episode already has a saved playable source. The app never assumes TMDB can supply a stream.
- Directional focus, remote media-key registration, modal focus containment, one-level Back handling, focus restoration, root exit confirmation and pause/save when the app is hidden.
- Larger supporting text, reduced-motion preference and TMDB attribution.

## Build

```sh
npm run build
npm run build:direct
```

`npm run build` produces the classic deferred IIFE web bundle in `dist/` that Direct hosts. The phone companion is a React app built by `npm run build:phone` into `dist-phone/`; its source lives in `src/phone`. `npm run build:direct` builds both bundles, copies them into the native app, runs the native integration checks, and writes the unsigned development package `artifacts/CineSphere-Direct-0.1.0-dev.tpk` with the SDK's development signature. `npm run build:tv` builds and signs the release package, installs it over the existing app on the connected TV, launches it and checks startup health; see [Update CineSphere Direct on the TV](#update-cinesphere-direct-on-the-tv). No other command signs with the TV profile, installs, or contacts a TV.

Each build records `native/CineSphere.Direct/res/app/build-manifest.json` and copies it into the signed package as `build-manifest.json`. The manifest contains a content-derived build ID, commit and dirty flag, plus digests of the source, TV bundle, phone bundle and native assembly. `npm run release:check -- --path <package>` rejects unsigned or `-dev.tpk` packages, and `npm run release:verify -- --manifest <manifest> --url http://127.0.0.1:19376` compares the build served by the running TV with the signed package. Signing preserves the previous signed package and its manifest in `artifacts/rollback/`.

CineSphere Direct targets **Tizen 9+**; the web bundle is compiled for Chromium 76 or later. The former WGT edition was removed on 2026-11-01. The existing signed WGT artifact is retained only as a rollback and is no longer built.

## Update CineSphere Direct on the TV

These steps update **CineSphere Direct** (`org.cinesphere.direct`), the native Tizen 9+ edition currently used on the Samsung **QE65S90FATXXH**. Direct is the only installable edition and has no automatic in-app updater.

Run the commands from this repository on the configured Mac. The TV must be on, reachable on the local network and in Developer Mode with this Mac allowed. The existing `bigscreen` Samsung signing profile must include this TV. The local .NET 6/Tizen workload and npm dependencies must already be installed; see [Direct setup](docs/direct-phone.md).

### One command

```sh
npm run build:tv
```

This builds the TV web app and the phone remote, copies both into the native app, runs the native integration checks, builds the Tizen package, records the build manifest, signs it with the `bigscreen` profile, installs it over the existing app without uninstalling, launches it and checks the startup heartbeats through the loopback-only diagnostic endpoint. It then verifies that the running TV serves the same build ID and digests as the signed package. The signed package and its manifest are written to `artifacts/tv-update/`. The previous signed package and manifest are copied to `artifacts/rollback/` before signing, so a rejected build can be reinstalled. The `tizen` and `sdb` CLIs must be on `PATH`; `TIZEN_CLI` and `SDB_CLI` can point at their full paths.

Record the acceptance result with the [TV acceptance checklist](docs/acceptance.md).

| Option | Effect |
| --- | --- |
| `--no-tests` | Skip the native integration checks. |
| `--no-sign` | Build the unsigned development package only. |
| `--no-deploy` | Build and sign only; do not contact a TV. |
| `--profile NAME` | Signing profile (default `bigscreen`). |
| `--device TARGET` | Select a TV by serial (`IP:port`) or `sdb devices` name. |
| `--connect ADDR` | Run `sdb connect ADDR` before looking for the TV. |

Pass options after `--`, for example `npm run build:tv -- --no-deploy`. `DIRECT_DOTNET` overrides the .NET 6 SDK (default: `.local/dotnet6/dotnet`).

The script does not run the unit, browser or device suites. Run `npm run check` for those; see [Checks](#checks).

### Manual update

If the unified script cannot be used, run the same steps by hand.

1. Check that the intended TV is connected:

   ```sh
   /Users/hammeradam/tizen-studio/tools/sdb devices
   ```

   Expect `QE65S90FATXXH` with state `device`. If it is absent, reconnect using its current IP address (the configured address is currently `192.168.1.87`):

   ```sh
   /Users/hammeradam/tizen-studio/tools/sdb connect 192.168.1.87:26101
   ```

2. Run checks and build the latest source. Stop if any command fails:

   ```sh
   npm test
   npm run build:direct
   npm run test:browser
   npm run test:direct
   ```

   `build:direct` builds the web UI, copies it into the native app, runs native integration checks and creates `artifacts/CineSphere-Direct-0.1.0-dev.tpk`. That package has the SDK's development signature. Run the main browser and Direct suites sequentially because they share test-output directories.

3. Sign the package with the configured Samsung certificate. The release helper preserves the previous signed package, refuses unsigned or development packages, and records the build manifest:

   ```sh
   TV_UPDATE_CLI="/Users/hammeradam/tizen-studio/tools/ide/bin/tizen"
   TV_UPDATE_DIR="$PWD/artifacts/tv-update"

   node scripts/release.mjs rollback \
     --signed "$TV_UPDATE_DIR/CineSphere-Direct-0.1.0-signed.tpk" \
     --dir "$PWD/artifacts/rollback" \
     --manifest "$TV_UPDATE_DIR/build-manifest.json"

   node scripts/release.mjs sign \
     --tizen "$TV_UPDATE_CLI" \
     --artifact "$PWD/artifacts/CineSphere-Direct-0.1.0-dev.tpk" \
     --profile bigscreen \
     --out "$TV_UPDATE_DIR" \
     --name CineSphere-Direct-0.1.0-signed.tpk

   node scripts/release.mjs check-signed \
     --path "$TV_UPDATE_DIR/CineSphere-Direct-0.1.0-signed.tpk"

   cp native/CineSphere.Direct/res/app/build-manifest.json \
     "$TV_UPDATE_DIR/build-manifest.json"
   ```

   Use an absolute output directory: this CLI may resolve relative paths against its own installation directory. The profile supplies the existing certificate credentials; do not put passwords into these commands.

4. Install the signed package over the existing app and launch it:

   ```sh
   node scripts/release.mjs install \
     --tizen "$TV_UPDATE_CLI" \
     --signed "$TV_UPDATE_DIR/CineSphere-Direct-0.1.0-signed.tpk" \
     --development "$PWD/artifacts/CineSphere-Direct-0.1.0-dev.tpk" \
     --device QE65S90FATXXH

   node scripts/release.mjs run \
     --tizen "$TV_UPDATE_CLI" \
     --package org.cinesphere.direct \
     --device QE65S90FATXXH
   ```

   This briefly interrupts CineSphere. Do not uninstall first: keeping the app ID, signing identity and local origin preserves its existing settings, saved titles and progress during an ordinary update.

5. Verify startup and the installed build identity through the loopback-only diagnostic endpoint:

   ```sh
   /Users/hammeradam/tizen-studio/tools/sdb -s 192.168.1.87:26101 \
     forward tcp:19376 tcp:9376

   python3 - <<'PY'
   import json
   import urllib.request

   request = urllib.request.Request(
       "http://127.0.0.1:19376/tv/status",
       headers={"X-CineSphere-TV": "1"},
   )
   with urllib.request.urlopen(request, timeout=5) as response:
       health = json.load(response)["health"]
   print(json.dumps(health, indent=2))
   assert health["active"]
   assert health["nativeTickAgeMs"] is not None
   assert health["appHeartbeatAgeMs"] is not None
   PY

   node scripts/release.mjs verify \
     --manifest "$PWD/artifacts/tv-update/build-manifest.json" \
     --url http://127.0.0.1:19376

   /Users/hammeradam/tizen-studio/tools/sdb -s 192.168.1.87:26101 \
     forward --remove tcp:19376
   ```

   Both heartbeat ages should be recent, and the build ID served by the TV must match the signed package. These readings establish startup responsiveness, not that the intermittent freeze is resolved. If the app freezes, capture diagnostics before restarting when possible; if it exits, reopen it once and retrieve the persistent previous-run record. See [freeze diagnostics](docs/direct-phone.md#inspecting-an-unresponsive-app). Record the result with the [TV acceptance checklist](docs/acceptance.md).

## Checks

```sh
npx playwright install chromium
npm run check
```

`check` uses Turborepo to run independent TypeScript, React Hooks/Query lint, formatting, unit tests and web builds concurrently. Native checks finish before the browser suites, which run sequentially to avoid sharing test-output directories or racing .NET builds. It does not sign, install, or contact a TV. Native checks and Direct browser tests use `DOTNET_BIN` when set, then the local `.local/dotnet6/dotnet` SDK if present, otherwise `dotnet` on PATH. CI installs .NET SDK 6.0.428 directly. Individual commands are `check:types`, `lint`, `check:format`, `test`, `test:browser`, `test:production`, `test:direct`, and `test:native`. Release-only commands (`build:tv`, `release:manifest`, `release:check`, `release:verify`) are never part of `check`.

Turborepo is integrated as a single-package workspace; npm and the source layout
stay the same. `npm run build` runs type checking alongside the cached TV bundle
in `dist/`, and
`npm run build:phone` caches the phone bundle in `dist-phone/`. Repeated builds
inside the browser and Direct workflows reuse these outputs. Missing output
files are restored from the cache. The raw `build:web` and `bundle:phone` scripts
are implementation tasks; use the public build commands above.

Checks and bundles use the local `.turbo/cache`, which CI also saves using GitHub
Actions cache. No Turbo account or remote cache is required. Native checks and
browser suites always execute during `check`; native packaging, signing,
deployment, release manifests and reminder jobs stay outside Turbo caching.
`DOTNET_BIN`, `CINESPHERE_PHONE_DIR` and Playwright configuration overrides pass
through to the uncached checks. `VITE_*` variables and `.env*` files invalidate
bundle caches. Use `npx turbo run check:types lint check:format test build:web
bundle:phone --force` to rerun cached tasks, or append `-- --dry=json` to
`npm run check` to inspect its task graph without executing it.

`npm run check:turbo` verifies cache boundaries in a disposable snapshot. It
checks actual bundle imports against declared inputs, unrelated-edit stability,
source/config/environment invalidation, cold and warm builds, and byte-identical
restoration after deleting generated outputs. It never changes active source or
build output. TV bundling excludes `src/phone`; phone bundling watches its own
source and shared `src/platform` code. The broad type check remains required by
`npm run build` and the browser-check graph, without invalidating bundles for
unrelated test or phone-only edits. Lint and format caches track their actual
source/configuration file types rather than documentation.

After `npm run check`, run `npm run check:turbo -- --warm` to require actual cache
hits for all six cacheable tasks in the current checkout. This mode fails on a
cold task and never runs browser/native suites. Use the same environment as the
check run, including `CI`. Reports are written to `.turbo/cache-verification.json`
and `.turbo/cache-verification-warm.json`.

The Quality workflow runs both verification modes, saves/restores the task
cache, and uploads `turbo-cache-evidence` containing verification reports, Turbo
run summaries and the restored cache key. To validate reuse across runners, run
the workflow twice on the same commit (manual dispatch is supported), inspect
the second run's restored key and task summaries, and confirm both warm audits
pass. Local verification does not establish hosted cache reuse.

See [Turbo's single-package guide](https://turborepo.dev/docs/guides/single-package-workspaces).

Unit checks cover directional navigation, media URL validation and IndexedDB persistence. Browser checks cover remote navigation, list persistence after reload, search, modal containment, settings, mocked authenticated TMDB access, episodes and playback/progress using a local CC0 MP4 fixture. The browser suite uses isolated storage and no real TMDB credentials. Production smoke checks verify the built IIFE and CSP separately; development browser checks include cancellation of the next-episode countdown. See [the testing strategy](docs/testing.md) for focused commands, fixture rules, worktree ports and the optional catalog benchmark.

## Project map

- `src/App.tsx`: routes, screen wiring and playback/cast orchestration.
- `src/features/`: feature views and hooks (`catalog`, `home`, `library`, `onboarding`, `phone`, `playback`, `settings`).
- `src/app/`: app-level hooks such as the phone remote-command channel.
- `src/phone/`: React phone companion (`components`, framework-free `core`).
- `src/platform/`: Direct protocol, transport, runtime detection and the native bridge.
- `src/components/`: shared UI controls.
- `src/styles/`: design tokens and feature stylesheets.
- `src/lib/remote.ts`: geometric remote focus and Tizen key registration.
- `src/lib/storage.ts`: IndexedDB schema and transactions.
- `src/lib/tmdb.ts`: direct authenticated API client, normalization and cache.
- `src/lib/providers.ts`, `src/lib/cinezo.ts` and `src/features/playback/WebPlayer.tsx`: provider URLs and the shared external-player boundary.
- `src/features/onboarding/Onboarding.tsx`, `src/lib/connection.ts`: guided setup and uncached token validation.
- `scripts/release.mjs`: build identity, signed-artifact checks and post-launch bundle verification; `scripts/build-tv.sh` orchestrates packaging, signing and installation.
- `docs/acceptance.md`: the physical-TV acceptance checklist and rollback record.
- `tests/fixtures/catalog.ts`: test-only sample titles served through mocked TMDB endpoints; excluded from the app bundle.
- `output/cinesphere/`: original concept images and interaction notes.

## Limits and next steps

The Direct edition has been tested on a QE65S90F running Tizen 9.0, including the phone companion on a real handset; the outstanding checks were signed off on 2026-11-04. See [device validation and remaining limitations](docs/reviews/2026-10-30-device-validation.md). Other Samsung models and emulator compatibility remain unverified. Signed installation requires your own Samsung certificate and device information. Video codecs, HTTPS certificates and CORS depend on the TV and media host. The Direct native player supports captured HLS and DASH through its browser engines, source-provided quality choices, and available audio tracks. DRM, native Samsung AVPlay, seeking thumbnails and multiple profiles are not implemented. Track and quality availability depend on the source and engine. Phone pairing is available in Direct through Settings (and during first-run setup). The native player supports supplied, captured and OpenSubtitles tracks; catalog language does not imply media audio availability.

The direct client token is readable by someone with access to the app/device. Do not ship a shared secret in a public bundle. Saved data is local to the installed app/origin and is not synced between devices. Clearing the app’s data or uninstalling may remove it. Cached JSON does not make images or streams available offline.

Before wider distribution, confirm the target TV year/model, choose a media-source integration, review TMDB commercial terms, and repeat the physical-device checklist for that hardware. No native-player quality badges such as Dolby Vision or 4K are shown without actual source capability information. Direct can capture supported VidSrc, VidLink and Vidy streams for native playback, with provider fallback when capture is unsupported. Provider integration, observed progress and fallback behavior remain subject to provider changes and the pending physical checks. See [provider integration notes](docs/providers.md).

## References and credits

[CleanFrame](https://github.com/nthnclrk/CleanFrame) informed the focus/Back principles and packaged-app workflow. CineSphere is an independent React implementation; it does not copy CleanFrame code, fonts, photos, private identifiers or undocumented Samsung Home/startup helpers.

[Samsung remote control](https://developer.samsung.com/smarttv/develop/guides/user-interaction/remote-control.html), [application configuration](https://developer.samsung.com/smarttv/develop/guides/fundamentals/configuring-tv-applications.html), [video element playback](https://developer.samsung.com/smarttv/develop/guides/multimedia/media-playback/using-video-elements.html), [TMDB API](https://developer.themoviedb.org/reference/intro/getting-started).

See [third-party notices](THIRD_PARTY_NOTICES.md).

## Improvement roadmap

Open work is tracked in one ordered list: [open backlog](docs/backlog.md). Historical context lives in [the persisted review and roadmap](docs/improvement-roadmap.md) and [phase 1 implementation plan](docs/superpowers/plans/2026-10-23-playback-phase-1.md).

Whole-codebase review: [findings and remaining limitations](docs/reviews/2026-10-29-codebase-review.md).

Direct phone remote: [build, pairing and local-network limitations](docs/direct-phone.md). The separate Tizen 9+ Direct edition serves the phone UI itself and supports TV-approved pairing for up to eight equal remotes, each remembered for 30 days of use (silent reconnect across tab closes and TV restarts, forgettable from either device; TV Settings lists offline phones and forgets them one at a time), text entry, button or swipe-touchpad navigation, native and provider playback control, provider touchpad control, a now-playing card with poster, title and season/episode plus Next episode (provider Next briefly returns the TV to the app and reopens VidSrc on the next episode; native Next uses the saved next source), and browsing the catalog with Play on TV / Open on TV casting. In Direct, Play opens external providers immediately in full-screen cursor mode, with no mode chooser or persistent instruction bar; the pointer hides after five idle seconds. QE65S90F/Tizen 9.0 LAN and VidSrc playback/control checks are recorded in [device validation](docs/reviews/2026-10-30-device-validation.md).

Build-only packaging is shared by `npm run build:direct` and `npm run build:tv -- --no-deploy`.
The package identity comes from `native/CineSphere.Direct/tizen-manifest.xml`.
SDK resolution is `DIRECT_DOTNET`, then `.local/dotnet6/dotnet`, then `dotnet` on PATH.
`build:direct` never signs for a device or contacts a TV; `build:tv` retains its
signing and default deployment behavior. Use `--no-sign` for a development package.

Browser checks write to `test-results/browser`; production smoke checks to
`test-results/production`; Direct checks to `test-results/direct`. Local server reuse is off by default; set
`PLAYWRIGHT_REUSE_SERVER=1` only when intentionally testing an existing dev server.
The resume regression cases now run as ordinary tests. Physical acceptance and
the remaining seek confirmation work are tracked in the [backlog](docs/backlog.md).
