# CineSphere for Samsung Tizen

A React + TypeScript TV app based on the CineSphere designs in `output/cinesphere`. No application backend. All personal state lives in IndexedDB on the device.

## Run locally

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:5173. Use arrow keys, Enter and Escape, or click. The interface uses a 1920 × 1080 design canvas that scales to fit the browser or TV. Scrollable shelves and pages follow remote focus.

## What works in this first implementation

- Home, movie and television browsing, title details, seasons and episodes, search with direct text input and a remote-operated alphabetic keyboard, My List and settings.
- Movies and TV browsing include full-catalog genre filters and Popular, Newest, Oldest and Highest rated sorting. Genre choices scroll horizontally with remote focus. Failed pagination retries the same page and successful pagination focuses the first new title. All browsing requires a configured TMDB connection.
- Back from a title restores search text and keyboard state, browse filters and sorting, loaded pages, scroll positions and the focused card without repeating catalog requests. This lasts within the current navigation history; selecting a navigation tab or changing the connection/language starts fresh.
- First-run onboarding guides you through obtaining a TMDB API Read Access Token, checks it directly with TMDB, and saves it on this device. There is no bundled movie catalog. Existing connections skip setup; disconnecting returns to setup.
- Direct TMDB requests power catalog, search, details, recommendations and episodes. Use your **API Read Access Token**, not the shorter v3 API key. Connection changes are validated before saving. Responses are cached in IndexedDB for 30 minutes, with stale-cache fallback after network errors.
- IndexedDB stores settings, saved titles, per-episode media sources and viewing progress. No localStorage or backend is used. The app has one local profile.
- External web-player modes: Cinezo (default) and VidSrc open a movie/episode page without a stream URL prompt. Both share loading/slow-load status, Reload, Use native player and Watch fullscreen. Frames are display-only: CineSphere retains remote focus, Back/OK reveals controls, and the next Back returns to Details. Provider page controls cannot be operated; use native playback for remote playback controls. Hiding the app removes the iframe and returning requires manual reload. Third-party players manage their own playback and ads; availability and timestamp sync remain unverified. These providers may require interaction or ignore autoplay preferences.

- Native HTML video playback from a user-supplied HTTPS source. Choose Native player in Settings, or Use native player from the external-player toolbar. The first Play opens the source editor for an HTTPS video URL and optional WebVTT subtitle URL. Subsequent Play and Continue Watching launch a saved valid source directly; Continue Watching uses native playback regardless of the preferred provider. Edit source in the player, or Playback options on Details when native progress exists, opens the editor with Start over. Missing or invalid saved sources open the editor. Supports pause, mute, subtitles, ten-second seek, resume, start over, playback errors and replay.
- Continue Watching includes Manage, per-entry Remove and Undo for the latest removal. Removal clears that entry’s resume progress while retaining saved video sources; changes persist on this device.
- Series details restore the last season, continue unfinished episodes, and find the next unwatched episode across seasons. Empty or unavailable episode lists cannot start playback. External players continue an episode without promising timestamp resume.
- Mark movies and individual episodes watched or unwatched in Details. Continue Watching management also supports Mark as watched with Undo. Completion uses a threshold of up to 15 seconds or 5% for short videos.
- Newly connected devices get a two-step playback guide before their first Play. Choose a provider, review its controls and open it for a real test. Repeat the guide in Settings. Existing installations retain their player choice.
- Offline and TMDB failures offer connection retry and Settings. Reconnection refreshes active catalog views; rejected credentials remain saved for correction.
- Native playback hides title, controls and timeline after three idle seconds. Arrows/OK reveal controls first; media keys act immediately. Pause, buffering and playback prompts keep controls visible. Back returns to Details.
- Native-player next-episode prompt and optional countdown when the next episode already has a saved playable source. The app never assumes TMDB can supply a stream.
- Directional focus, remote media-key registration, modal focus containment, one-level Back handling, focus restoration, root exit confirmation and pause/save when the app is hidden.
- Larger supporting text, reduced-motion preference and TMDB attribution.

## Tizen build

```sh
npm run build
npm run package:tizen
```

The production build emits a classic deferred IIFE script, relative assets, `config.xml`, an app icon and the approved TMDB logo. The package command writes `artifacts/CineSphere-0.1.0-unsigned.wgt`; it does not sign, install, connect to a TV or change the TV Home behavior.

The initial target is **Tizen 6.5+**, with JavaScript/CSS compiled for Chromium 76 or later. This is a development baseline, not verified device compatibility. See [Tizen setup and device validation](docs/tizen.md) before installation.

## Checks

```sh
npm test
npx playwright install chromium
npm run test:browser
```

Unit checks cover directional navigation, media URL validation and IndexedDB persistence. Browser checks cover remote navigation, list persistence after reload, search, modal containment, settings, mocked authenticated TMDB access, episodes and playback/progress using a local CC0 MP4 fixture. The browser suite uses isolated storage and no real TMDB credentials. It also verifies the production IIFE under the widget content security policy and cancellation of the next-episode countdown.

## Project map

- `src/App.tsx`: routes, catalog state, saved titles and playback orchestration.
- `src/components/`: TV views and shared controls.
- `src/lib/remote.ts`: geometric remote focus and Tizen key registration.
- `src/lib/storage.ts`: IndexedDB schema and transactions.
- `src/lib/tmdb.ts`: direct authenticated API client, normalization and cache.
- `src/lib/providers.ts`, `src/lib/cinezo.ts` and `src/components/WebPlayer.tsx`: provider URLs and the shared external-player boundary.
- `src/components/Onboarding.tsx`, `src/lib/connection.ts`: guided setup and uncached token validation.
- `tests/fixtures/catalog.ts`: test-only sample titles served through mocked TMDB endpoints; excluded from the app bundle.
- `public/config.xml`: Tizen package manifest and network policy.
- `output/cinesphere/`: original concept images and interaction notes.

## Limits and next steps

The Samsung device/emulator has not been tested. Signed installation requires your own Samsung certificate and device information. Video codecs, HTTPS certificates and CORS depend on the TV and media host. Adaptive streaming, DRM, native Samsung AVPlay, track enumeration, seeking thumbnails, multiple profiles and account/pairing flows are not implemented. The native player uses one optional external subtitle track; catalog language does not imply media audio availability.

The direct client token is readable by someone with access to the app/device. Do not ship a shared secret in a public bundle. Saved data is local to the installed app/origin and is not synced between devices. Clearing the app’s data or uninstalling may remove it. Cached JSON does not make images or streams available offline.

Before wider distribution, confirm the target TV year/model, choose a media-source integration, review TMDB commercial terms, and run the physical-device checklist. No native-player quality badges such as Dolby Vision or 4K are shown without actual source capability information. VidSrc runs its own UI and source selection. CineSphere does not extract its stream URLs, intercept its ads, or claim progress from undocumented messages. See [provider integration notes](docs/providers.md).

## References and credits

[CleanFrame](https://github.com/nthnclrk/CleanFrame) informed the focus/Back principles and packaged-app workflow. CineSphere is an independent React implementation; it does not copy CleanFrame code, fonts, photos, private identifiers or undocumented Samsung Home/startup helpers.

[Samsung remote control](https://developer.samsung.com/smarttv/develop/guides/user-interaction/remote-control.html), [application configuration](https://developer.samsung.com/smarttv/develop/guides/fundamentals/configuring-tv-applications.html), [video element playback](https://developer.samsung.com/smarttv/develop/guides/multimedia/media-playback/using-video-elements.html), [TMDB API](https://developer.themoviedb.org/reference/intro/getting-started).

See [third-party notices](THIRD_PARTY_NOTICES.md).

## Improvement roadmap

See [the persisted review and roadmap](docs/improvement-roadmap.md) and [phase 1 implementation plan](docs/superpowers/plans/2026-10-23-playback-phase-1.md).

Whole-codebase review: [findings and remaining limitations](docs/reviews/2026-10-29-codebase-review.md).

Experimental arrow-controlled external-player cursor: [native companion build and TV setup](docs/native-cursor.md). The legacy companion’s DALi tap path did not work on the tested TV; use the Direct edition for its verified VidSrc control path.

Direct phone remote: [build, pairing and local-network limitations](docs/direct-phone.md). The separate Tizen 9+ Direct edition serves the phone UI itself and supports TV-approved pairing, text entry, navigation, native playback and provider touchpad control. In Direct, Play opens external providers immediately in full-screen cursor mode, with no mode chooser or persistent instruction bar; the pointer hides after five idle seconds. QE65S90F/Tizen 9.0 LAN and VidSrc playback/control checks are recorded in [device validation](docs/reviews/2026-10-30-device-validation.md).
