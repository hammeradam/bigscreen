# Direct phone remote: React and TypeScript port

Design agreed 2026-11-02. This document covers moving the phone companion from
the hand-written page in `native/CineSphere.Direct/res/phone` to a React 18 +
TypeScript build under `src/phone`, packaged into the same TPK. It changes how
the page is built, not what it does.

## Intent

The remote started as a button pad. It now holds pairing, state polling, text
replacement, a scrubber, hold-to-repeat, three gesture families, haptics,
provider cursor control, provider playback, tap-to-click and a connection
indicator in one 767-line IIFE. The next backlog items with real value — browse
and cast, a now-playing card — add screens and data views.

Two forces make the port worth doing now:

1. Multi-screen features would otherwise be built twice.
2. The page already ships inside the TPK, so a build step adds no deployment
   burden; every phone change already requires `build:direct` and an install.

The plan is to port the existing screen with identical behavior and DOM, share
the protocol types with the TV app, and move the timing-sensitive logic into
framework-free modules that can be unit tested.

## Goals

- React 18 + TypeScript phone UI, packaged into the TPK.
- Protocol and state types imported from `src/platform/directProtocol.ts`.
- Imperative core (queue, polling, gestures, playback, haptics, transport)
  outside React, covered by Vitest.
- All existing Direct phone browser tests pass unchanged.

## Non-goals

- No new phone features and no visual redesign.
- No protocol change; version stays 3.
- No router, state library, component library or CSS-in-JS.
- No phone dev server or HMR pairing flow.
- No HTTPS, PWA, wake lock or clipboard work.

## Anti-goals

- Any behavior or DOM contract change that makes the existing phone tests fail.
- Moving timing logic into React state or effects.
- Serving phone assets from anywhere other than the TV.
- Changing the TV bundle's IIFE/`finalize-build` path.

## Constraints

- `RemoteServer` serves the phone page at `/` from the phone directory and the
  API from the same origin. Tokens stay in `sessionStorage`, never in URLs.
- The phone file allowlist is explicit (`RemoteServer.cs:229`): only
  `index.html`, `remote.js` and `remote.css` are served today.
- The phone page must work offline apart from the TV (no CDN, no remote fonts).
- Field values are write-only; secret fields stay masked.
- `playwright.direct.config.ts` runs the native host on port 9376 and serves the
  phone directory from the repository.

## Design

### Build and packaging

- `vite.phone.config.ts`: root `src/phone`, `@vitejs/plugin-react`, `base: "./"`,
  `build.outDir: "../../dist-phone"`, `emptyOutDir: true`, target `es2020`.
  Output is an ES-module app; the TV bundle keeps its IIFE settings.
- `package.json`: add `build:phone`. `build:direct` runs it before packaging;
  `test:direct` runs it before Playwright.
- `scripts/build-direct.sh`: after the TV build, clear
  `native/CineSphere.Direct/res/phone` and copy `dist-phone/.` into it, the same
  way `res/app` is generated.
- `playwright.direct.config.ts`: the host is started with
  `--serve dist dist-phone 9376` instead of the source phone directory.
- `RemoteServer.ServeAsset`: serve any path under the phone directory (same
  traversal and symlink checks as `/app/`), replacing the three-name allowlist.
  The phone page references `./assets/...`, which resolves to `/assets/...`.

### Source layout

```
src/phone/index.html
src/phone/main.tsx
src/phone/App.tsx
src/phone/phone.css
src/phone/core/transport.ts
src/phone/core/commands.ts
src/phone/core/polling.ts
src/phone/core/gestures.ts
src/phone/core/playback.ts
src/phone/core/haptics.ts
src/phone/core/pairing.ts
src/phone/components/...
```

`core` has no React imports. Components receive snapshots and callbacks.

### Core responsibilities

- **transport**: token storage, `fetch` wrapper, status/error mapping,
  disconnect.
- **commands**: 8-deep queue, one command in flight, host revision per request,
  409/reconnect handling, clearing on disconnect, position/seek/click/key
  dispatch.
- **polling**: `/api/state` every 800 ms connected and 2.5 s disconnected;
  pause while hidden and resume immediately; per-generation in-flight guard;
  round-trip measurement mapped to good/slow/lost.
- **gestures**: provider drag with tap-to-click (under 10 px and 500 ms),
  provider two-finger seek and tap; app touchpad navigation (40 px step), edge
  swipe (24 px edge, 60 px travel), two-finger seek (60 px per 10 s step) and
  two-finger tap.
- **playback**: time formatting, clamping, optimistic pending position
  (1500 ms hold, 2 s tolerance), 150 ms scrub throttle.
- **pairing**: request/confirm flow, phone label, secret-field typing rules.
- **haptics**: 8 ms vibration for discrete actions only.

### React layer

- `useRemote()` owns the core instances in refs, subscribes to their snapshots
  and exposes actions. React state is only the rendered snapshot.
- Hold-to-repeat and pointer gestures use refs and timers, not render state.
- Preserve the current DOM contract exactly: every id, role, accessible name
  and `aria-*` attribute in `res/phone/index.html` must appear in the React
  markup, including `#touch-surface` with `role="region"`,
  `aria-label="Swipe to navigate the TV"`, `#seek`, `#seek-time`, `#click`,
  `#dpad`, `#touch-section`, `#text-controls`, `#playback`, `#link`, `#error`,
  `#confirmation`, `#connection`, `#reconnect`.
- `phone.css` is a direct port of `remote.css`; class names do not change.

### Shared protocol

- Import `DirectStatus`, `RemoteField`, `RemoteCommand`, and the limit
  constants from `src/platform/directProtocol.ts`.
- Outgoing commands are typed as `Omit<RemoteCommand, "id">` plus
  `hostRevision`, so the phone cannot drift from the host's shape.

### Tests

- The 24 Direct phone Playwright tests remain the acceptance net and must pass
  unchanged.
- New Vitest coverage for core modules: queue depth and one-in-flight pacing,
  409/reconnect behavior, polling generation guard, hidden-tab pause and
  immediate resume, round-trip classification, pending-seek hold, gesture
  thresholds, and time formatting.
- Native server tests gain `assets/` serving plus traversal and symlink
  rejection cases; the existing 470 checks stay.
- `check` runs the phone build, so CI covers it.

### Docs

- README build and update sections gain `build:phone`.
- `docs/direct-phone.md` notes where the phone source lives and how it is built.
- The device validation record gets a short entry with final counts.

## Behavior parity checklist

- Pairing: request, code, approval, rejection, reconnect, disconnect.
- Layout switch persists for the session and hides the pad correctly.
- D-pad: six-pixel phone steps, hold-to-repeat, single-shot OK.
- Touch surface: navigation, edge Back, two-finger seek/tap in app mode.
- Provider: cursor drag, tap-to-click, two-finger seek/tap, Click button.
- Text: field list, mask for secret fields, 8192 limit, replace only.
- Playback: scrubber, optimistic hold, ±10 s, play/pause, mute.
- Connection: latency indicator, hidden-tab polling pause, errors.

## Risks and mitigations

- **Timing drift** in queue, polling and gestures. Mitigate by porting the core
  modules first with unit tests, then the view, and by keeping all intervals.
- **DOM contract drift** would fail the Playwright suite loudly; keep markup
  identical and port it before adding anything.
- **Widening the phone allowlist** could expose files. Keep the existing
  traversal and symlink checks, serve only the phone directory, and add tests.
- **Bundle size** grows by roughly the React runtime (~140 KB gzipped on the
  LAN). Acceptable; no code splitting is needed.
- **Playwright flakiness** from timers. Do not change intervals during the port.

## Decisions made

- A separate Vite config for the phone rather than a multi-entry TV build:
  isolates the TV packaging path and lets the phone target modern browsers.
- ES modules for the phone; the TV bundle keeps IIFE.
- Plain CSS; no CSS-in-JS or UI library.
- No router now; add one only when a second screen exists.
- React holds only snapshots; all timing stays in core modules.

## Left to the builder

- Exact module APIs, component decomposition and test file names.
- Whether pairing is a component or part of `App`.
- How the core notifies React (subscription vs. callback plus `useSyncExternalStore`).
- Porting order for individual handlers as long as behavior and DOM stay fixed.
