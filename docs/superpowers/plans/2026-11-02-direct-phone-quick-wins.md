# Direct Phone Quick Wins Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add hold-to-repeat, a playback scrubber, pad gestures, haptics, and hidden-tab polling with a connection indicator to the Direct phone companion.

**Architecture:** The phone page (`native/CineSphere.Direct/res/phone/`) already owns all remote gestures and polls the host. Four features are page-only. The scrubber needs one new validated command (`position`) through `RemoteProtocol` to `applyRemoteCommand`, which is the only host/TV change. Protocol version moves from 2 to 3.

**Tech Stack:** Plain ES2020 browser script, HTML/CSS, TypeScript (TV app), C# .NET 6 (Direct host), Playwright (Direct and browser suites), Vitest.

**Spec:** [Direct phone companion ideas](../../direct-phone-ideas.md), Quick wins section.

## Global Constraints

- Do not commit or create a branch unless the user asks. The working tree already contains unrelated changes (`README.md`, `src/features/catalog/Browse.tsx`, `tests/browser/browse.spec.ts`) and uncommitted phone remote work.
- `tests/browser/browse.spec.ts:76` ("automatic loading continues from the first appended title...") fails in the current working tree before this plan. Record it; do not fix it here.
- The phone page keeps tokens out of URLs and never receives field values. Do not add either.
- Gestures in `#touch-surface` must not change provider cursor behavior. Provider mode keeps drag-to-move and the `Click at cursor` button exactly as they are.
- All new browser behavior stays inside the existing `remote.js` IIFE; no build step or module split.
- Protocol version becomes **3** in both `RemoteProtocol.Version` and `directProtocolVersion`.
- Position command limit is **86400 seconds** in both languages.

## Review Focus

- A held arrow while the network stalls: repeats must stop, must not refill the 8-deep page queue, and must not vibrate on every repeat.
- Scrubbing while an 800 ms state poll is in flight: the slider must not snap back to the polled time mid-drag.
- A second finger landing during a one-finger swipe: the navigation step gesture must be cancelled, not run beside the two-finger gesture.
- Hiding the tab mid-request: polling must resume on return without overlapping requests for the same generation or going permanently silent.
- Very short or unknown-duration playback: the slider must not produce NaN, a negative max, or seek past the end.
- Synthetic or already-released pointers: `setPointerCapture` must not throw through the gesture handler.

---

## File Structure

- `native/CineSphere.Direct/res/phone/remote.js` — all five behaviors; grows by roughly 120 lines.
- `native/CineSphere.Direct/res/phone/index.html` — scrubber markup and connection indicator.
- `native/CineSphere.Direct/res/phone/remote.css` — scrubber and indicator styles.
- `native/CineSphere.Direct/Remote/RemoteProtocol.cs` — version, position property and validation.
- `src/platform/directProtocol.ts` — version, position type and limit.
- `src/features/phone/controller.ts` — apply the position command to the TV video.
- `native/direct-tests/ProtocolCases.cs` — position validation coverage.
- `tests/direct/phone.spec.ts` — page behavior coverage; one end-to-end scrubber assertion in the existing playback test.
- `tests/phone-controller.test.ts`, `tests/phone-state.test.ts`, `tests/browser/phone-commands.spec.ts`, `tests/browser/direct-cursor.spec.ts` — fixture protocol version only.

---

### Task 1: Absolute playback position and scrubber

**Files:**
- Modify: `native/CineSphere.Direct/Remote/RemoteProtocol.cs`
- Modify: `src/platform/directProtocol.ts`
- Modify: `src/features/phone/controller.ts:263-286`
- Modify: `native/CineSphere.Direct/res/phone/index.html:79-88`
- Modify: `native/CineSphere.Direct/res/phone/remote.css:176-179`
- Modify: `native/CineSphere.Direct/res/phone/remote.js` (`render`, `command`)
- Test: `native/direct-tests/ProtocolCases.cs`
- Test: `tests/direct/phone.spec.ts:143-197`
- Test fixture updates: the four files listed at the end of the File Structure section.

**Interfaces:**
- Consumes: the existing `command(value)` queue in `remote.js`; `applyRemoteCommand(command)` in `controller.ts`.
- Produces:
  - `RemoteCommand.position?: number | null` (TypeScript) and `public double? Position { get; set; }` (C#).
  - `RemoteProtocol.PositionLimit = 86400` and `commandPositionLimit = 86400`.
  - Phone command shape `{ type: "position", position: <seconds> }`.
  - Elements `#seek` (range input) and `#seek-time` (text).

- [ ] **Step 1: Write the failing native validation test**

Add a `PositionCommand` method to `ProtocolCases` and call it at the end of `Run`, after `AddressRefreshDoesNotBlock` and `ResponseWriteTimeout`:

```csharp
private static async Task PositionCommand(Action<bool, string> check)
{
    using var fixture = new DirectFixture();
    var server = fixture.Server;
    async Task<HttpResponseMessage> Send(string path, object? body = null, string? token = null, bool tv = false) =>
        await fixture.Send(path, body, token, tv);
    async Task<JsonElement> Json(HttpResponseMessage response) => await fixture.Json(response, check);
    var token = await fixture.Pair(check);
    long revision = (await Json(await Send("/tv/status", tv: true))).GetProperty("hostRevision").GetInt64();
    await Json(await Send("/api/command", new { type = "position", position = 120, hostRevision = revision }, token));
    var delivered = await Json(await Send("/tv/commands", tv: true));
    check(delivered.GetProperty("commands")[0].GetProperty("position").GetDouble() == 120, "an absolute playback position is delivered");
    check((await Send("/api/command", new { type = "position", position = -1, hostRevision = revision }, token)).StatusCode == HttpStatusCode.BadRequest, "a negative playback position is rejected");
    check((await Send("/api/command", new { type = "position", position = 86401, hostRevision = revision }, token)).StatusCode == HttpStatusCode.BadRequest, "a playback position beyond the limit is rejected");
    check((await Send("/api/command", new { type = "position", hostRevision = revision }, token)).StatusCode == HttpStatusCode.BadRequest, "a position command without a value is rejected");
}
```

- [ ] **Step 2: Write the failing phone scrubber tests**

Add these helpers near the top of `tests/direct/phone.spec.ts`; Tasks 2–5 reuse them:

```ts
const appState = (overrides: Record<string, unknown> = {}) => ({
  protocolVersion: 3,
  hostRevision: 0,
  pairing: null,
  pending: null,
  paired: true,
  mode: "app",
  title: "CineSphere",
  fields: [],
  playback: null,
  ...overrides,
});

async function openMockPhone(browser: Browser, state: object) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const phone = await context.newPage();
  const commands: Array<Record<string, any>> = [];
  await phone.addInitScript(() =>
    sessionStorage.setItem("cinesphere-session", "fixture-session"),
  );
  await phone.route("**/api/state", (route) => route.fulfill({ json: state }));
  await phone.route("**/api/command", async (route) => {
    commands.push(route.request().postDataJSON());
    await route.fulfill({ json: { accepted: true, id: commands.length } });
  });
  await phone.goto("/");
  return { context, phone, commands };
}
```

In the existing `"phone controls native playback and TV mute UI stays in sync"` test, after the final `Play` assertion, read the TV duration and scrub to half. The slider must not snap back while a poll lands between `input` and `change`:

```ts
const duration = await page
  .locator("video")
  .evaluate((v: HTMLVideoElement) => v.duration);
const target = Math.max(1, Math.floor(duration / 2));
const seek = phone.locator("#seek");
await expect(seek).toBeVisible();
await seek.evaluate((element: HTMLInputElement, value: number) => {
  element.value = String(value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
}, target);
await phone.waitForTimeout(1000);
expect(Number(await seek.inputValue())).toBe(target);
await seek.evaluate(() => {
  document
    .getElementById("seek")!
    .dispatchEvent(new Event("change", { bubbles: true }));
});
await expect
  .poll(() =>
    page
      .locator("video")
      .evaluate((v: HTMLVideoElement) => Math.abs(v.currentTime - target)),
  )
  .toBeLessThan(1.5);
```

Add a second test for an unknown or zero duration:

```ts
test("the scrubber handles an unknown duration", async ({ browser }) => {
  const { context, phone } = await openMockPhone(
    browser,
    appState({
      playback: { playing: false, time: 0, duration: 0, muted: false },
    }),
  );
  await expect(phone.locator("#seek")).toHaveAttribute("max", "0");
  expect(await phone.locator("#seek").inputValue()).toBe("0");
  await context.close();
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `.local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj`
Expected: the delivered-position check reports a client error, or the position is absent.

Run: `npx playwright test --config playwright.direct.config.ts tests/direct/phone.spec.ts -g "phone controls native playback"`
Expected: FAIL because `#seek` does not exist.

- [ ] **Step 4: Implement the protocol**

In `RemoteProtocol.cs`: set `Version = 3`, add `public const int PositionLimit = 86400;`, add `public double? Position { get; set; }` to `RemoteCommand`, and extend `ValidateCommand`:

```csharp
bool position = command.Type == "position" && command.Position is double value &&
    double.IsFinite(value) && value >= 0 && value <= PositionLimit;
bool valid = mode == "provider"
    ? key || command.Type == "click" || (command.Type == "pointer" && ...)
    : key || command.Type is "play" or "pause" or "mute" || position ||
      (command.Type == "seek" && ...) || (command.Type == "text" && ...);
...
if (command.Type != "position") command.Position = null;
```

Keep the existing provider expression unchanged.

In `src/platform/directProtocol.ts`: set `directProtocolVersion = 3`, add `export const commandPositionLimit = 86400;`, and add `position?: number | null;` to `RemoteCommand`.

In `tests/protocol-contract.test.ts`, add `expect(integer("PositionLimit")).toBe(commandPositionLimit);` and import `commandPositionLimit`.

- [ ] **Step 5: Implement TV-side application**

In `controller.ts` `applyRemoteCommand`, after the existing `seek` branch:

```ts
else if (
  command.type === "position" &&
  typeof command.position === "number" &&
  Number.isFinite(command.position)
) {
  const end = Number.isFinite(video.duration)
    ? Math.max(0, video.duration - 0.1)
    : command.position;
  video.currentTime = Math.max(0, Math.min(end, command.position));
}
```

- [ ] **Step 6: Implement the phone scrubber**

In `index.html`, inside `#playback`, before the first `.row`:

```html
<div class="seekbar">
  <input
    id="seek"
    type="range"
    min="0"
    max="0"
    step="1"
    value="0"
    aria-label="Playback position"
  /><span id="seek-time">0:00 / 0:00</span>
</div>
```

In `remote.css`, add:

```css
.seekbar {
  margin-top: 10px;
}
#seek {
  width: 100%;
  min-height: 0;
  padding: 0;
  border: 0;
  background: transparent;
  accent-color: #eac38b;
}
#seek-time {
  display: block;
  color: #b3c0cc;
  font-size: 0.85rem;
  margin-top: 4px;
}
```

In `remote.js`, hoist the existing `format` helper out of `render` to the IIFE scope, add `let seekDragging = false, seekTimer;`, and add:

```js
function sendPosition() {
  clearTimeout(seekTimer);
  seekTimer = undefined;
  const position = Number($("seek").value);
  if (Number.isFinite(position)) void command({ type: "position", position });
}
$("seek").addEventListener("input", () => {
  seekDragging = true;
  const time = Number($("seek").value);
  const duration = Number($("seek").max);
  $("seek-time").textContent = `${format(time)} / ${format(duration)}`;
  clearTimeout(seekTimer);
  seekTimer = setTimeout(sendPosition, 150);
});
$("seek").addEventListener("change", () => {
  sendPosition();
  seekDragging = false;
});
```

In `render`, while `!seekDragging`, set `$("seek").max` to `Math.floor(playback.duration || 0)` and `$("seek").value` to `Math.min(Math.floor(playback.time || 0), max)`. Always update `#seek-time` from the polled values. In `clearCommands`, also `clearTimeout(seekTimer); seekTimer = undefined;`.

- [ ] **Step 7: Run the tests to verify they pass**

Run: `.local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj`
Expected: all checks pass, including the four position checks.

Run: `npx playwright test --config playwright.direct.config.ts tests/direct/phone.spec.ts -g "phone controls native playback"`
Expected: PASS.

- [ ] **Step 8: Align protocol fixtures**

Change `protocolVersion: 2` to `3` in `tests/phone-controller.test.ts`, `tests/phone-state.test.ts`, `tests/browser/phone-commands.spec.ts`, and `tests/browser/direct-cursor.spec.ts`. Change the two `== 2` assertions and the "version two" messages in `native/direct-tests/ProtocolCases.cs` to 3.

Run: `npm test` and `npm run test:browser`
Expected: unit tests pass; browser tests pass apart from the recorded pre-existing failure.

---

### Task 2: Hold-to-repeat on arrows

**Files:**
- Modify: `native/CineSphere.Direct/res/phone/remote.js` (replace the `[data-key]` click block)
- Test: `tests/direct/phone.spec.ts`

**Interfaces:**
- Consumes: `command(value)`.
- Produces: no new exported API; arrows repeat, OK and Back stay single-shot.

- [ ] **Step 1: Write the failing test**

Use the `appState` and `openMockPhone` helpers added in Task 1, then add:

```ts
test("holding an arrow repeats it and holding OK does not", async ({
  browser,
}) => {
  const { context, phone, commands } = await openMockPhone(
    browser,
    appState(),
  );
  const right = phone.getByRole("button", { name: "Right", exact: true });
  const box = (await right.boundingBox())!;
  await phone.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await phone.mouse.down();
  await phone.waitForTimeout(700);
  await phone.mouse.up();
  await expect
    .poll(() => commands.filter((c) => c.key === "ArrowRight").length)
    .toBeGreaterThanOrEqual(2);

  const ok = phone.getByRole("button", { name: "OK", exact: true });
  const okBox = (await ok.boundingBox())!;
  await phone.mouse.move(okBox.x + okBox.width / 2, okBox.y + okBox.height / 2);
  await phone.mouse.down();
  await phone.waitForTimeout(700);
  await phone.mouse.up();
  expect(commands.filter((c) => c.key === "Enter")).toHaveLength(1);
  await context.close();
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test --config playwright.direct.config.ts tests/direct/phone.spec.ts -g "holding an arrow"`
Expected: FAIL with only one `ArrowRight`.

- [ ] **Step 3: Implement hold-to-repeat**

Replace the `document.querySelectorAll("[data-key]")` click block with:

```js
const repeatDelayMs = 450;
const repeatIntervalMs = 110;
let repeatTimer;
let repeatToken = 0;
function stopRepeat() {
  repeatToken++;
  clearTimeout(repeatTimer);
  repeatTimer = undefined;
}
function repeatKey(button, token, haptic) {
  if (token !== repeatToken || !connected) return;
  void command({ type: "key", key: button.dataset.key }, haptic).then(
    (sent) => {
      if (!sent || token !== repeatToken) return;
      repeatTimer = setTimeout(
        () => repeatKey(button, token, false),
        repeatIntervalMs,
      );
    },
  );
}
document.querySelectorAll("[data-key]").forEach((button) => {
  const key = button.dataset.key;
  const repeatable =
    key === "ArrowUp" ||
    key === "ArrowDown" ||
    key === "ArrowLeft" ||
    key === "ArrowRight";
  button.addEventListener("pointerdown", (event) => {
    if (!connected || !repeatable) return;
    stopRepeat();
    const token = repeatToken;
    void command({ type: "key", key }, true);
    repeatTimer = setTimeout(
      () => repeatKey(button, token, false),
      repeatDelayMs,
    );
    event.preventDefault();
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    button.addEventListener(type, stopRepeat);
  button.addEventListener("click", (event) => {
    if (repeatable && event.detail !== 0) return;
    void command({ type: "key", key });
  });
});
```

The second `command` argument is ignored until Task 3 adds the `haptic` parameter; keep these calls as written.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx playwright test --config playwright.direct.config.ts tests/direct/phone.spec.ts -g "holding an arrow"`
Expected: PASS.

Also run the existing navigation and touchpad tests:
Run: `npx playwright test --config playwright.direct.config.ts tests/direct/phone.spec.ts -g "touchpad|navigation"`
Expected: PASS.

---

### Task 3: Haptics

**Files:**
- Modify: `native/CineSphere.Direct/res/phone/remote.js` (`command` and repeat calls)
- Test: `tests/direct/phone.spec.ts`

**Interfaces:**
- Consumes: `openMockPhone` and `appState` from Task 2.
- Produces: `command(value, haptic = true)`.

- [ ] **Step 1: Write the failing test**

```ts
test("discrete commands vibrate once but repeats do not", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const phone = await context.newPage();
  await phone.addInitScript(() => {
    sessionStorage.setItem("cinesphere-session", "fixture-session");
    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      value: () => {
        (window as any).vibrations =
          ((window as any).vibrations || 0) + 1;
        return true;
      },
    });
  });
  await phone.route("**/api/state", (route) =>
    route.fulfill({ json: appState() }),
  );
  await phone.route("**/api/command", (route) =>
    route.fulfill({ json: { accepted: true, id: 1 } }),
  );
  await phone.goto("/");
  const right = phone.getByRole("button", { name: "Right", exact: true });
  const box = (await right.boundingBox())!;
  await phone.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await phone.mouse.down();
  await phone.waitForTimeout(700);
  await phone.mouse.up();
  await expect
    .poll(() => phone.evaluate(() => (window as any).vibrations || 0))
    .toBe(1);
  await context.close();
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test --config playwright.direct.config.ts tests/direct/phone.spec.ts -g "vibrate once"`
Expected: FAIL because `navigator.vibrate` is never called (0).

- [ ] **Step 3: Implement haptics**

Add above `command`:

```js
function feedback() {
  if (typeof navigator.vibrate === "function") navigator.vibrate(8);
}
```

Change the signature to `function command(value, haptic = true)` and call `if (haptic) feedback();` immediately after the `connected`/`token` guard. Task 2 already passes `true` for the first press and `false` for repeats. Do not call `feedback` from `pumpCommands`, `accumulatePointer`, or any pointer-move path.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx playwright test --config playwright.direct.config.ts tests/direct/phone.spec.ts -g "vibrate once"`
Expected: PASS.

---

### Task 4: Pad gestures

**Files:**
- Modify: `native/CineSphere.Direct/res/phone/remote.js` (surface handlers and `clearNavGesture`)
- Test: `tests/direct/phone.spec.ts`

**Interfaces:**
- Consumes: `openMockPhone`/`appState`, `command(value, haptic)`, existing `navStep = 40`.
- Produces: no new API. App-mode gestures only; provider mode is untouched.

- [ ] **Step 1: Write the failing tests**

Use synthetic `PointerEvent`s so two fingers and an edge start can be expressed. Add a local helper:

```ts
async function dispatchPointer(
  phone: Page,
  type: string,
  id: number,
  x: number,
  y: number,
) {
  await phone.evaluate(
    ({ type, id, x, y }) => {
      const pad = document.getElementById("touch-surface")!;
      pad.dispatchEvent(
        new PointerEvent(type, {
          pointerId: id,
          clientX: x,
          clientY: y,
          bubbles: true,
          cancelable: true,
          pointerType: "touch",
          isPrimary: id === 1,
        }),
      );
    },
    { type, id, x, y },
  );
}
```

Then three tests, each opening a fresh mock phone, clicking `Touchpad`, and dispatching:

```ts
test("an edge swipe sends Back", async ({ browser }) => {
  const { context, phone, commands } = await openMockPhone(
    browser,
    appState({
      playback: { playing: true, time: 30, duration: 120, muted: false },
    }),
  );
  await phone.getByRole("button", { name: "Touchpad", exact: true }).click();
  await dispatchPointer(phone, "pointerdown", 1, 4, 300);
  await dispatchPointer(phone, "pointermove", 1, 100, 300);
  await dispatchPointer(phone, "pointerup", 1, 100, 300);
  await expect
    .poll(() => commands.filter((c) => c.key === "Escape").length)
    .toBe(1);
  await context.close();
});

test("a two-finger swipe seeks without a navigation step", async ({
  browser,
}) => {
  const { context, phone, commands } = await openMockPhone(
    browser,
    appState({
      playback: { playing: true, time: 30, duration: 120, muted: false },
    }),
  );
  await phone.getByRole("button", { name: "Touchpad", exact: true }).click();
  await dispatchPointer(phone, "pointerdown", 1, 100, 300);
  await dispatchPointer(phone, "pointerdown", 2, 140, 300);
  await dispatchPointer(phone, "pointermove", 1, 180, 300);
  await dispatchPointer(phone, "pointermove", 2, 220, 300);
  await dispatchPointer(phone, "pointerup", 1, 180, 300);
  await dispatchPointer(phone, "pointerup", 2, 220, 300);
  await expect
    .poll(() =>
      commands
        .filter((c) => c.type === "seek")
        .reduce((sum, c) => sum + (c.delta || 0), 0),
    )
    .toBeGreaterThanOrEqual(10);
  expect(commands.some((c) => c.type === "key")).toBe(false);
  await context.close();
});

test("a two-finger tap toggles playback", async ({ browser }) => {
  const { context, phone, commands } = await openMockPhone(
    browser,
    appState({
      playback: { playing: true, time: 30, duration: 120, muted: false },
    }),
  );
  await phone.getByRole("button", { name: "Touchpad", exact: true }).click();
  await dispatchPointer(phone, "pointerdown", 1, 100, 300);
  await dispatchPointer(phone, "pointerdown", 2, 140, 300);
  await dispatchPointer(phone, "pointerup", 1, 100, 300);
  await dispatchPointer(phone, "pointerup", 2, 140, 300);
  await expect.poll(() => commands.some((c) => c.type === "pause")).toBe(true);
  expect(commands.some((c) => c.key === "Enter")).toBe(false);
  await context.close();
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx playwright test --config playwright.direct.config.ts tests/direct/phone.spec.ts -g "edge swipe|two-finger"`
Expected: FAIL; no Escape, seek, or pause commands are sent.

- [ ] **Step 3: Implement the gesture state machine**

Add state beside `navGesture`:

```js
let edgeGesture = null,
  multiGesture = null;
const edgeSize = 24;
const activePointers = new Map();
const average = (values) => values.reduce((a, b) => a + b, 0) / values.length;
```

Wrap every `setPointerCapture` in `try { ... } catch {}` so synthetic or already-released pointers do not throw.

`pointerdown`, app mode only:

- Add the pointer to `activePointers`.
- If two or more pointers are active: clear `navGesture` and `edgeGesture`, and create `multiGesture = { startX, startY, x, y, moved: 0, startedAt: performance.now() }` from the average of all active points.
- Else if `event.clientX <= edgeSize`: create `edgeGesture = { id, startX, startY }` instead of `navGesture`.
- Else keep the existing `navGesture` construction.
- Keep provider mode's `pointer` branch first and unchanged.

`pointermove`, app mode only:

- If `multiGesture`: update the pointer position, compute average x/y, set `moved = max(moved, hypot(x - startX, y - startY))`. If `|dx| >= 60` and `|dx| > |dy|`, send `{ type: "seek", delta: dx > 0 ? 10 : -10 }` and reset the baseline to the current average. Prevent default.
- Else if `edgeGesture`: if `dx >= 60` and `dx > |dy| * 1.5`, send `{ type: "key", key: "Escape" }` once and clear `edgeGesture`. Prevent default.
- Else run the existing single-finger arrow-step logic.

`pointerup`, app mode only:

- Delete the pointer from `activePointers`.
- If `multiGesture` and `activePointers.size === 0`: if `moved < 12` and elapsed under 500 ms and `state.playback` exists, send `{ type: state.playback.playing ? "pause" : "play" }`. Clear `multiGesture`.
- Else if `edgeGesture` belongs to this pointer: clear it; if total movement is under 12 px, send `Enter` (a tap at the edge still means OK).
- Else keep the existing single-finger tap logic.

`clearNavGesture` must also clear `edgeGesture`, `multiGesture`, and `activePointers`. The `pointercancel`/`lostpointercapture` handler must delete from `activePointers` and clear the matching gestures.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx playwright test --config playwright.direct.config.ts tests/direct/phone.spec.ts -g "edge swipe|two-finger"`
Expected: PASS.

Run the existing single-finger tests:
Run: `npx playwright test --config playwright.direct.config.ts tests/direct/phone.spec.ts -g "touchpad"`
Expected: PASS.

---

### Task 5: Hidden-tab polling and connection quality

**Files:**
- Modify: `native/CineSphere.Direct/res/phone/index.html:20-24`
- Modify: `native/CineSphere.Direct/res/phone/remote.css`
- Modify: `native/CineSphere.Direct/res/phone/remote.js` (`pollState`, `disconnected`, visibility listener)
- Test: `tests/direct/phone.spec.ts`

**Interfaces:**
- Consumes: `openMockPhone`/`appState`.
- Produces: `#link` element with classes `good`, `slow`, `lost`; `statePollingEpoch` guard.

- [ ] **Step 1: Write the failing tests**

```ts
test("the phone shows connection latency", async ({ browser }) => {
  const { context, phone } = await openMockPhone(browser, appState());
  await expect(phone.locator("#link")).toBeVisible();
  await expect(phone.locator("#link")).toHaveClass(/good/);
  await expect(phone.locator("#link")).toHaveText(/\d+ ms/);
  await context.close();
});

test("polling pauses while hidden and resumes on return", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const phone = await context.newPage();
  let polls = 0;
  await phone.addInitScript(() =>
    sessionStorage.setItem("cinesphere-session", "fixture-session"),
  );
  await phone.route("**/api/state", (route) => {
    polls++;
    return route.fulfill({ json: appState() });
  });
  await phone.route("**/api/command", (route) =>
    route.fulfill({ json: { accepted: true, id: 1 } }),
  );
  await phone.goto("/");
  await expect(phone.locator("#connection")).toHaveText("Connected to your TV");
  const before = polls;
  await phone.evaluate(() => {
    let hidden = true;
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => hidden,
    });
    (window as any).setHidden = (value: boolean) => {
      hidden = value;
      document.dispatchEvent(new Event("visibilitychange"));
    };
    (window as any).setHidden(true);
  });
  await phone.waitForTimeout(1800);
  expect(polls - before).toBeLessThanOrEqual(1);

  await phone.evaluate(() => (window as any).setHidden(false));
  await expect.poll(() => polls, { timeout: 3000 }).toBeGreaterThan(before + 1);
  await context.close();
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx playwright test --config playwright.direct.config.ts tests/direct/phone.spec.ts -g "latency|pauses while hidden"`
Expected: FAIL; `#link` is absent and polling continues while hidden.

- [ ] **Step 3: Implement the indicator markup and styles**

After `#connection` in the header:

```html
<p id="link" class="link" hidden></p>
```

CSS:

```css
.link {
  min-height: 0;
  margin: 4px 0 0;
  font-size: 0.8rem;
}
.link.good {
  color: #9fd7a8;
}
.link.slow {
  color: #eac38b;
}
.link.lost {
  color: #ffb7b7;
}
```

- [ ] **Step 4: Implement measurement and visibility handling**

Add:

```js
let statePollingEpoch = -1;
function setLink(kind, ms) {
  const link = $("link");
  link.hidden = false;
  link.className = `link ${kind}`;
  link.textContent = kind === "lost" ? "Connection lost" : `${ms} ms`;
}
function hideLink() {
  $("link").hidden = true;
}
```

In `pollState`, guard with `if (epoch !== generation || !token || statePollingEpoch === epoch) return;`, set `statePollingEpoch = epoch`, record `const started = performance.now()`, compute `const elapsed = Math.round(performance.now() - started)` after the request, call `setLink(elapsed < 400 ? "good" : "slow", elapsed)` before `render(next)`, and clear `statePollingEpoch` in `finally`. Change the tail schedule to `if (epoch === generation && token && !document.hidden) stateTimer = ...`.

In `disconnected`, call `setLink("lost")`. In the disconnect handler and when no token is present, call `hideLink()`.

Add:

```js
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    clearTimeout(stateTimer);
    stateTimer = undefined;
  } else if (token && generation) {
    void pollState(generation);
  }
});
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx playwright test --config playwright.direct.config.ts tests/direct/phone.spec.ts -g "latency|pauses while hidden"`
Expected: PASS.

Run the full Direct suite:
Run: `npm run test:direct`
Expected: all tests pass.

---

### Task 6: Documentation and status

**Files:**
- Modify: `docs/direct-phone.md`
- Modify: `docs/direct-phone-ideas.md`

- [ ] **Step 1: Update the phone guide**

In `docs/direct-phone.md` step 4, add: holding an arrow repeats it; the scrubber seeks by position; pad gestures are edge-swipe Back, two-finger swipe ±10 seconds, two-finger tap play/pause; the header shows round-trip latency. State that gestures apply only while the TV is in the app, not in provider cursor mode.

- [ ] **Step 2: Mark the backlog**

In `docs/direct-phone-ideas.md`, add a line under the intro: "Implemented 2026-11-02: hold-to-repeat, playback scrubber, pad gestures, haptics, hidden-tab polling and connection quality." Mark those five quick-win headings with `**Status:** implemented 2026-11-02.` Update the protocol-version constraint from 2 to 3 and the summary table "Tier" cells to `Implemented`.

- [ ] **Step 3: Final verification**

Run:
- `npm test`
- `npm run check:types`
- `npm run lint`
- `.local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj`
- `npm run test:direct`
- `npm run test:browser`

Expected: everything passes except the recorded pre-existing `tests/browser/browse.spec.ts:76` failure. Report it by name; do not fix it in this plan.
