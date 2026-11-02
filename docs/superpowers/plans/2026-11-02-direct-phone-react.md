# Direct Phone Remote React Port Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move the Direct phone companion from the hand-written page in `native/CineSphere.Direct/res/phone` to a React 18 + TypeScript app under `src/phone`, built into the TPK, without changing behavior or DOM.

**Architecture:** A separate Vite build (`vite.phone.config.ts`) bundles the React UI and the imperative core (command queue, polling, gestures, playback) from `src/phone`. The core is framework-free and unit tested with Vitest; React only renders snapshots and wires events. The native host serves the built assets from the phone directory, and the existing 24 Direct Playwright tests act as the acceptance net.

**Tech Stack:** React 18, TypeScript, Vite, Vitest, Playwright, .NET 6 native host.

**Spec:** `docs/superpowers/specs/2026-11-02-direct-phone-react-design.md`

## Global Constraints

- Work stays on `main` in the current working tree. Do not commit, branch or create a worktree unless the user asks.
- Protocol stays version 3. No command, state field or host behavior changes.
- The React app must reproduce the current DOM exactly: every id, role, accessible name and `aria-*` attribute in the current page must exist after the port.
- All timing constants are preserved verbatim: 800 ms connected poll, 2500 ms disconnected poll, 65 ms pointer throttle, 40 px nav step, 24 px edge, 60 px swipe travel, 10 px / 500 ms tap, 150 ms scrub throttle, 1500 ms pending-seek hold with 2 s tolerance, 8 ms haptics.
- No new runtime dependencies beyond React, already present.
- Field values are write-only; secret fields stay masked. Tokens stay in `sessionStorage`, never in URLs.
- The existing 24 Direct phone tests must pass unchanged.
- The phone page is served from the TV at `/`; no CDN, no remote fonts.

## Review Focus

1. A provider tap that drifts more than 10 px must move the cursor and must not click.
2. A second finger on the provider pad must stop pointer movement and produce seek steps only.
3. A hidden phone tab must not poll, and returning must poll immediately rather than after the interval.
4. A poll that started before a scrub completes must not snap the scrubber thumb backwards.
5. A 409 host-revision response must clear queued commands without replaying them.

---

### Task 1: Phone build and serving plumbing

**Files:**
- Create: `vite.phone.config.ts`
- Create: `src/phone/index.html`, `src/phone/main.tsx`, `src/phone/App.tsx`, `src/phone/phone.css`
- Modify: `package.json`, `tsconfig.json`, `.gitignore`, `playwright.direct.config.ts`
- Modify: `native/CineSphere.Direct/RemoteServer.cs:229`
- Test: `native/direct-tests/ProtocolCases.cs`

**Interfaces:**
- Produces: `npm run build:phone` writes `dist-phone/index.html` and `dist-phone/assets/*`.
- Produces: `CINESPHERE_PHONE_DIR` overrides the phone directory in `playwright.direct.config.ts`; default stays `native/CineSphere.Direct/res/phone` until Task 7.
- Produces: the host serves any file under the phone directory, including `assets/`.

- [ ] **Step 1: Write failing native tests for phone assets**

In `native/direct-tests/ProtocolCases.cs`, add `PhoneAssets(check)` to the fixture run. It must create `assets/app.js` inside `fixture.PhoneDirectory`, then assert:

```csharp
check((await Send("/assets/app.js")).StatusCode == HttpStatusCode.OK, "a phone asset under assets is served");
check((await Send("/assets/../index.html")).StatusCode == HttpStatusCode.NotFound, "phone asset traversal is rejected");
check((await Send("/notes.txt")).StatusCode == HttpStatusCode.NotFound, "arbitrary phone files stay unavailable");
```

- [ ] **Step 2: Run it to verify it fails**

Run: `DIRECT_DOTNET=$PWD/.local/dotnet6/dotnet .local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj`
Expected: FAIL on "a phone asset under assets is served".

- [ ] **Step 3: Widen the phone allowlist**

In `RemoteServer.ServeAsset`, widen the phone allowlist to `index.html`, `assets/`, and the legacy `remote.js`/`remote.css` that the old page still uses until Task 7. Keep the existing `..` rejection, root-prefix check and symlink check:

```csharp
if (!app && relative != "index.html" && !relative.StartsWith("assets/", StringComparison.Ordinal) && relative is not ("remote.js" or "remote.css"))
    throw new RemoteRequestError(404);
```

- [ ] **Step 4: Run the native tests**

Run: `DIRECT_DOTNET=$PWD/.local/dotnet6/dotnet .local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj`
Expected: PASS with the previous 470 checks plus the new ones.

- [ ] **Step 5: Add the phone Vite build**

Create `vite.phone.config.ts`:

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  root: "src/phone",
  base: "./",
  plugins: [react()],
  build: {
    outDir: "../../dist-phone",
    emptyOutDir: true,
    target: "es2020",
  },
});
```

Create `src/phone/index.html` with the same meta charset, viewport, referrer, title and `<main>` root as the current page, loading `./main.tsx`. Create `src/phone/main.tsx` rendering a placeholder `<App />` that outputs only `<main id="phone-root" />`. Create `src/phone/App.tsx` as that placeholder. Create `src/phone/phone.css` as a copy of the current `remote.css` (unchanged).

- [ ] **Step 6: Wire scripts and config**

In `package.json` add `"build:phone": "vite build --config vite.phone.config.ts"` and prepend it to `test:direct`. Add `vite.phone.config.ts` to the `tsconfig.json` include and `dist-phone/` to `.gitignore`.

In `playwright.direct.config.ts`, read the phone directory once:

```ts
const phoneDir =
  process.env.CINESPHERE_PHONE_DIR ??
  "native/CineSphere.Direct/res/phone";
```

and pass `phoneDir` as the second `--serve` argument.

- [ ] **Step 7: Verify the build and the untouched suite**

Run: `npm run build:phone`
Expected: `dist-phone/index.html` and `dist-phone/assets/*` exist.

Run: `npm run test:direct`
Expected: 24 passed (the default phone directory is still the hand-written page).

---

### Task 2: Command queue core

**Files:**
- Create: `src/phone/core/commands.ts`
- Test: `tests/phone-commands.test.ts`

**Interfaces:**
- Produces:

```ts
import type { RemoteCommand, DirectStatus } from "../../platform/directProtocol";
export type OutgoingCommand = Omit<RemoteCommand, "id">;
export type RequestFailure = { status: number; reconnect?: boolean; message: string };
export type CommandQueue = {
  enqueue(command: OutgoingCommand): Promise<boolean>;
  pointer(dx: number, dy: number): void;
  clear(): void;
  update(status: DirectStatus | null): void;
  setConnected(value: boolean): void;
  flush(): void;
};
export function createCommandQueue(options: {
  send: (body: OutgoingCommand & { hostRevision: number }) => Promise<void>;
  onError: (message: string) => void;
  onBusy: () => void;
  onReconnect: () => void;
  onDisconnect: (failure: RequestFailure) => void;
  now?: () => number;
  schedule?: (callback: () => void, ms: number) => number;
  clearTimer?: (id: number) => void;
  max?: number;
  throttleMs?: number;
}): CommandQueue;
```

- [ ] **Step 1: Write the failing tests**

In `tests/phone-commands.test.ts`, use a manually advanced clock and a fake `schedule`/`clearTimer`. Cover:

```ts
it("keeps one command in flight", ...);
it("rejects the ninth queued command as busy", ...);
it("coalesces pointer movement into one throttled command", ...);
it("clears the queue without replay on a host-revision conflict", ...);
it("disconnects on a transport failure", ...);
```

Assertions: with `max: 8`, the 9th `enqueue` resolves `false` and calls `onBusy`; `send` is never called twice before its promise resolves; two `pointer(20, 0)` then `pointer(30, 0)` calls within 65 ms produce one send of `{ type: "pointer", dx: 50, dy: 0 }` after the throttle; a rejection with `{ status: 409, reconnect: false }` calls `onError`, clears the queue and never sends the next queued command; any other rejection calls `onDisconnect`.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run tests/phone-commands.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement the queue**

Port `pumpCommands`, `command` and `clearCommands` from `native/CineSphere.Direct/res/phone/remote.js` (lines 327-397 and the `command` function). Preserve: 8-deep limit and the "Controls are busy. Wait a moment, then try again." message; pointer coalescing clamped to ±200 per send with the 65 ms gap; `hostRevision` from `update(status)`; 409/non-reconnect clears and reports without replay; every other failure disconnects; `flush()` drains after each settled send.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run tests/phone-commands.test.ts`
Expected: PASS.

---

### Task 3: Polling core

**Files:**
- Create: `src/phone/core/polling.ts`
- Test: `tests/phone-polling.test.ts`

**Interfaces:**
- Produces:

```ts
import type { DirectStatus } from "../../platform/directProtocol";
import type { RequestFailure } from "./commands";
export type LinkState =
  | { quality: "good" | "slow"; ms: number }
  | { quality: "lost" };
export function createPolling(options: {
  request: () => Promise<DirectStatus>;
  onState: (status: DirectStatus) => void;
  onFailure: (failure: RequestFailure) => void;
  onLink: (state: LinkState) => void;
  isConnected: () => boolean;
  isHidden: () => boolean;
  now?: () => number;
  schedule?: (callback: () => void, ms: number) => number;
  clearTimer?: (id: number) => void;
}): { start(): void; stop(): void; refresh(): void };
```

- [ ] **Step 1: Write the failing tests**

Cover:

```ts
it("polls every 800 ms while connected and 2500 ms while disconnected", ...);
it("does not poll while hidden and polls immediately on return", ...);
it("classifies round trips under 400 ms as good and others as slow", ...);
it("ignores a state from a superseded generation", ...);
it("reports lost once on failure", ...);
```

Use a fake clock/scheduler; drive visibility by flipping `isHidden`.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run tests/phone-polling.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement polling**

Port `pollState` from `remote.js` lines 244-262. Keep the epoch guard (`statePollingEpoch`), the `hidden` skip, immediate re-poll on `refresh`/visibility return, and the 400 ms threshold.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run tests/phone-polling.test.ts`
Expected: PASS.

---

### Task 4: Playback helpers

**Files:**
- Create: `src/phone/core/playback.ts`
- Test: `tests/phone-playback.test.ts`

**Interfaces:**
- Produces:

```ts
export type PendingSeek = { position: number; at: number };
export function formatTime(seconds: number): string;
export function clampSeek(position: number, duration: number): number;
export function seekDisplay(input: {
  time: number;
  duration: number;
  dragging: boolean;
  pending: PendingSeek | null;
  now: number;
}): { value: number; pending: PendingSeek | null };
export const pendingSeekHoldMs = 1500;
export const pendingSeekToleranceSeconds = 2;
```

- [ ] **Step 1: Write the failing tests**

```ts
it("formats like the current page", () => {
  expect(formatTime(0)).toBe("0:00");
  expect(formatTime(90)).toBe("1:30");
  expect(formatTime(5400)).toBe("90:00"); // parity with the shipped page
});
it("clamps a position into the media", ...);
it("holds a pending seek while the TV catches up", ...);
it("drops a pending seek after the hold expires", ...);
it("shows the polled time once it agrees with the pending seek", ...);
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run tests/phone-playback.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement the helpers**

Port the pending-seek block from `remote.js` lines 201-216: hold while `now - pending.at < 1500` and `|time - pending.position| > 2`; otherwise clear it. Clear and dragging states come from the caller.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run tests/phone-playback.test.ts`
Expected: PASS.

---

### Task 5: Gesture core

**Files:**
- Create: `src/phone/core/gestures.ts`
- Test: `tests/phone-gestures.test.ts`

**Interfaces:**
- Produces:

```ts
export type GestureAction =
  | { type: "key"; key: string }
  | { type: "seek"; delta: number }
  | { type: "pointer"; dx: number; dy: number }
  | { type: "click" }
  | { type: "playbackToggle" };
export function createGestures(options: {
  now?: () => number;
  onAction: (action: GestureAction, haptic: boolean) => void;
}): {
  down(event: { id: number; x: number; y: number; mode: "app" | "provider"; layout: "buttons" | "touchpad" }): void;
  move(event: { id: number; x: number; y: number }): void;
  up(event: { id: number; x: number; y: number }): void;
  cancel(id: number): void;
  reset(): void;
};
```

- [ ] **Step 1: Write the failing tests**

Cover, with exact thresholds:

```ts
it("clicks a provider tap under 10 px and 500 ms", ...);
it("does not click when a provider tap drifts 12 px", ...);
it("emits pointer deltas for a provider drag", ...);
it("switches a provider drag to seek after a second finger", ...);
it("does not emit pointer deltas after the second finger lands", ...);
it("steps navigation every 40 px on the touchpad", ...);
it("sends Escape for an edge swipe of 60 px", ...);
it("cancels a navigation swipe when a second finger lands", ...);
it("toggles playback on a still two-finger tap under 500 ms", ...);
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run tests/phone-gestures.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement the state machine**

Port the pointer handlers from `remote.js` lines 536-700. Keep the provider branch (drag, tap-to-click, second-finger seek), app touchpad branch (nav step 40 px, edge 24 px / 60 px travel, two-finger seek ±10 s per 60 px, two-finger tap), and cancellation on `cancel`/reset. Emit actions; the caller owns throttling and haptics.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run tests/phone-gestures.test.ts`
Expected: PASS.

---

### Task 6: React UI port

**Files:**
- Create: `src/phone/useRemote.ts`
- Create: `src/phone/components/Pairing.tsx`, `Connection.tsx`, `LayoutSwitch.tsx`, `Dpad.tsx`, `TouchSurface.tsx`, `TextEntry.tsx`, `Playback.tsx`
- Modify: `src/phone/App.tsx`, `src/phone/main.tsx`, `src/phone/phone.css`
- Test: `tests/direct/phone.spec.ts` (unchanged)

**Interfaces:**
- Consumes: `createCommandQueue`, `createPolling`, `createGestures`, `seekDisplay`, `formatTime` from Tasks 2-5; `DirectStatus`, `RemoteField` from `src/platform/directProtocol.ts`.
- Produces: `useRemote()` returning `{ status, connection, link, error, pairing, pending, actions }`.

- [ ] **Step 1: Port the markup**

Reproduce `native/CineSphere.Direct/res/phone/index.html` exactly in React, including every id and attribute, in the same order. Keep `<main>`, the notice, the pairing section, the controls section, the layout switch, `#dpad` (Buttons layout, `data-key` buttons, accessible names Up/Left/OK/Right/Down), `#touch-section` (`role="region"`, `aria-label` updated per mode), `#touch-surface`, `#click`, the Back button, `#text-controls`, `#playback` (`#seek`, `#seek-time`, command buttons with `data-delta`), `#disconnect`, `#reconnect`, and `#error`.

- [ ] **Step 2: Wire transport, pairing and connection**

Implement `useRemote` with the token from `sessionStorage`, `request()` error mapping from `remote.js` (status/message/reconnect), the pairing request and poll (1000 ms), `#confirmation` text, status messages, and disconnect/reconnect. Read the pairing challenge from the `#pair=` URL fragment, then strip it with `history.replaceState(null, "", location.pathname)` so it stays out of navigation and referrers. On a non-auth failure keep the token and show `#reconnect`, which restarts the session; on 401/403 or `reconnect` clear the token, hide controls and return to pairing. Preserve the exact user-facing strings, including "Connected to your TV", "Waiting for TV approval", and the pairing-failure message.

- [ ] **Step 3: Wire layout, D-pad and hold-to-repeat**

Layout persists in `sessionStorage` under `cinesphere-layout`, default "buttons". D-pad sends key commands with haptics; each arrow repeats after 450 ms then every 110 ms with one repeat in flight; OK is single-shot; pointer capture and click suppression match the current page.

- [ ] **Step 4: Wire the touch surface**

Render `#touch-surface` with the current mode-specific label and heading/hint text. Route pointer events through `createGestures`, translating actions to commands: keys with haptics on edge tap, seeks without haptics, pointer deltas through `queue.pointer`, click with haptics, playbackToggle as play/pause only when `status.playback` exists.

- [ ] **Step 5: Wire text, playback and connection quality**

Text: field options from `status.fields`, password input for secret fields, 8192 max, "Replace field text" sends `{ type: "text", fieldId, text }`. Playback: `#playback` visible only when `status.playback`; use `seekDisplay`, 150 ms input throttle, `change` sends `{ type: "position", position }`; play/pause/seek/mute buttons send their commands. Link: good/slow/lost text and classes; pause polling while `document.hidden` and poll immediately on return.

- [ ] **Step 6: Run the full suite against the new app**

Run: `npm run build:phone && CINESPHERE_PHONE_DIR=dist-phone npx playwright test --config playwright.direct.config.ts`
Expected: 24 passed. Fix parity issues until green; do not edit the tests.

- [ ] **Step 7: Run type, lint, format and unit checks**

Run: `npm run check:types && npm run lint && npx prettier --check "src/**/*.{ts,tsx,css}" "tests/**/*.{ts,tsx,mjs,html}" && npm test`
Expected: all clean, 85 existing unit tests plus the new core tests pass.

---

### Task 7: Switch packaging, remove the old page, document

**Files:**
- Delete: `native/CineSphere.Direct/res/phone/index.html`, `remote.js`, `remote.css`
- Modify: `playwright.direct.config.ts` (default `dist-phone`)
- Modify: `scripts/build-direct.sh`
- Modify: `.gitignore`
- Modify: `README.md`, `docs/direct-phone.md`, `docs/reviews/2026-10-30-device-validation.md`

- [ ] **Step 1: Switch the default served directory**

Change the `playwright.direct.config.ts` default to `dist-phone`. Run: `npm run test:direct`
Expected: 24 passed without the environment override.

- [ ] **Step 2: Package the built phone page**

In `scripts/build-direct.sh`, after `npm run build`, add `npm run build:phone`, then clear `native/CineSphere.Direct/res/phone` and copy `dist-phone/.` into it, mirroring the `res/app` step. Remove the three hand-written files from the working tree and add `native/CineSphere.Direct/res/phone/` to `.gitignore`.

Narrow the phone allowlist in `RemoteServer.ServeAsset` to `index.html` and `assets/` by removing `remote.js` and `remote.css`, and add a native check that `/remote.js` now returns 404.

- [ ] **Step 3: Verify the TPK contents**

Run: `npm run build:direct`
Expected: native checks pass; the TPK builds. Then `unzip -l artifacts/CineSphere-Direct-0.1.0-dev.tpk | grep res/phone` shows `res/phone/index.html` and `res/phone/assets/...`.

- [ ] **Step 4: Update docs**

README: build instructions gain `build:phone` and note the phone source lives in `src/phone`. `docs/direct-phone.md`: replace the `--serve ... native/CineSphere.Direct/res/phone` example with `dist-phone` (or the generated `res/phone`), and describe where the phone source lives. Validation record: add a short entry with the final native, unit and Direct counts and the installed build.

- [ ] **Step 5: Full verification**

Run sequentially: `npm run check:types && npm run lint && npm run check:format && npm test && npm run test:direct && npm run test:native`
Expected: all pass; note any pre-existing browser-suite failures in `tests/browser/browse.spec.ts` separately, since they are outside this change.

- [ ] **Step 6: Install on the TV**

Sign with the `bigscreen` profile, install over `org.cinesphere.direct`, launch, and verify `/tv/status` health. Then confirm the phone page loads from the TV and pairs.
