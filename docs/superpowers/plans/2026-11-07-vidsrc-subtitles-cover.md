# VidSrc Subtitles and Provider Cover Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Capture VidSrc subtitle tracks during the provider session and expose them in a default-off native-player menu, and hide the provider page behind a loading cover while its playlist is captured.

**Architecture:** The provider capture script obtains the media playlist, then enumerates the subtitle menu, intercepts and fetches the VTT files in-page, and posts one `stream-subtitle` message per language before posting `stream-capture`. The native host validates and caches the texts, adds the labels to the stream handoff payload, and serves a text only to the trusted app document on `subtitle-claim`. The app renders a subtitle modal that defaults to Off, requests a language on demand, and plays the returned VTT as a Blob track. A second injected script (cover) blackens the provider page and mutes its videos only for capture-enabled VidSrc launches, self-removing if capture does not complete. The segment proxy remains a written plan only.

**Tech Stack:** React 19/TypeScript, Hls.js 1.4.12, Vitest, Playwright, C#/.NET 6 Tizen Direct host, Node test runner in `native/direct-tests`.

**Spec:** `docs/superpowers/specs/2026-11-07-vidsrc-subtitles-cover-design.md`

## Global Constraints

- Captured-stream subtitles always start **Off**, independent of `preferences.subtitles`.
- Capture bounds: at most 64 labels; label trimmed, 1–64 Unicode code points, no control characters, not `Off`/`Upload` case-insensitively; VTT starts with `WEBVTT`, ≤256 KB each; at most 4 MB total.
- Subtitle capture budget: 12 seconds; provider capture deadline stays 90 seconds; cover lifetime 95 seconds.
- The cover applies only when `streamCaptureEnabled` is true (VidSrc URL with `nativeStream=1` and a launch id). Never cover Cinezo or the deliberate VidSrc fallback.
- Only the trusted app document may claim subtitle text; provider documents never receive it.
- Do not implement the segment proxy in this plan. It stays in the design document.
- Do not persist or journal subtitle text, subtitle URLs, or captured stream URLs.
- Do not launch the TV app; install with `tizen install` only. Do not commit unless the user asks.
- Physical TV acceptance remains unsigned.

## Review Focus

- A title with no `#mSubs` menu must still hand off its playlist and open the native player; the subtitle button stays disabled.
- A subtitle fetch that hangs or 404s must not prevent the playlist handoff or leave the capture spinner stuck.
- A provider capture that never completes must remove the cover after 95 seconds so the user can use the provider instead of facing a permanent black screen.
- Back while the subtitle menu is open must close the menu and restore focus to the subtitle button, not leave the player.
- Switching a subtitle language, then Off, must remove the old track and revoke its Blob URL without leaking or leaving stale cues.

---

## File Structure

- `native/CineSphere.Direct/Host/StreamCapture.cs` — subtitle-capture and cover scripts.
- `native/CineSphere.Direct/Host/HostController.cs` — subtitle cache, message validation, handoff payload, claim delivery, cover injection.
- `native/direct-tests/StreamHandoffCases.cs` — host protocol and gating tests.
- `tests/stream-handoff.test.ts` — script extraction helper and existing playlist test.
- `tests/browser/stream-capture-script.spec.ts` — scripts against a fake provider page.
- `src/types.ts`, `src/features/playback/store.ts`, `src/features/playback/streamReturn.ts` — session-only stream metadata.
- `src/features/playback/useCapturedSubtitles.ts` — claim/Blob lifecycle.
- `src/features/playback/Player.tsx`, `PlayerControls.tsx`, `PlayerModals.tsx` — menu and controls.
- `src/styles/features-overlays.css` — subtitle list layout.
- `tests/browser/stream-subtitles.spec.ts` — end-to-end menu behavior.
- `docs/backlog.md`, the design doc, and the investigation record — evidence.

---

### Task 1: Host subtitle cache, handoff labels, and claim delivery

**Files:**
- Modify: `native/CineSphere.Direct/Host/HostController.cs` (fields near the stream fields; `ReportMessage`; `ReportStreamCapture`; add `ReportStreamSubtitle` and `ClaimSubtitle`; clear in `OpenProvider`/`Dispose`).
- Test: `native/direct-tests/StreamHandoffCases.cs`.

**Interfaces:**
- Produces: message kinds `stream-subtitle` (`{kind, generation, label, text}`), `subtitle-claim` (`{kind, launchId, label}`), and a `stream-capture` payload containing `subtitles: string[]` sorted ordinally.
- Consumes: existing `OpenProvider`, `PageLoaded`, `ReportMessage`, `ReturnToApp`, `ReturnUrl`.

- [x] **Step 1: Write the failing native checks**

Extend `StreamHandoffCases.Run` with a second fixture. Assertions, not full test code:

```csharp
var s = new HostCases.Fixture();
s.Host.Initialize(); s.Host.PageLoaded(HostController.AppUrl);
const string u = "https://vidsrc.buzz/embed/movie/1?nativeStream=1";
s.Host.OpenProvider(u, "capture-1"); s.Host.PageLoaded(u);
string Sub(string label, string text, long generation) => JsonSerializer.Serialize(new { kind = "stream-subtitle", generation, label, text });
string Capture(long generation) => JsonSerializer.Serialize(new { kind = "stream-capture", generation, playlist = "#EXTM3U\n#EXTINF:10,\nhttps://cdn.example.com/1.ts\n#EXT-X-ENDLIST", @base = "https://vidsrc.buzz/_stream?id=1" });
long g = s.Host.State.Generation;
s.Host.ReportMessage("{\"kind\":\"subtitle-claim\",\"launchId\":\"capture-1\",\"label\":\"English\"}");
check(!s.Surface.Evaluated.Any(x => x.Contains("cinesphere-subtitle")), "a provider document cannot claim a subtitle");
s.Host.ReportMessage(Sub("English", "WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nHi\n", g));
s.Host.ReportMessage(Sub("Português (BR)", "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nOlá\n", g));
s.Host.ReportMessage(Sub("Off", "WEBVTT\n", g));
s.Host.ReportMessage(Sub("bad\u0001label", "WEBVTT\n", g));
s.Host.ReportMessage(Sub("Old", "WEBVTT\n", g - 1));
s.Host.ReportMessage(Capture(g));
check(s.Log.Last().Contains("streamReturn=1"), "capture returns to the app with subtitle labels pending");
s.Host.PageLoaded(HostController.ReturnUrl + "&streamReturn=1");
s.Host.ReportMessage("{\"kind\":\"stream-claim\"}");
var delivered = s.Surface.Evaluated.Last(x => x.Contains("cinesphere-stream"));
check(delivered.Contains("\"subtitles\":[\"English\",\"Português (BR)\"]"), "only valid labels are handed to the app");
s.Host.ReportMessage("{\"kind\":\"subtitle-claim\",\"launchId\":\"capture-1\",\"label\":\"English\"}");
check(s.Surface.Evaluated.Any(x => x.Contains("cinesphere-subtitle") && x.Contains("Hi")), "the app can claim a captured subtitle");
s.Host.ReportMessage("{\"kind\":\"subtitle-claim\",\"launchId\":\"wrong\",\"label\":\"English\"}");
check(s.Surface.Evaluated.Count(x => x.Contains("cinesphere-subtitle")) == 1, "a wrong launch cannot claim a subtitle");
```

Add a provider-document claim check before returning (no `cinesphere-subtitle` evaluation), a repeat-claim check, and a reopen check: after `s.Host.OpenProvider(u, "capture-2")` and a new page load, claiming `English` from the app produces no new event. Add a 65-label loop and assert the delivered payload contains `L63` and not `L64`.

- [x] **Step 2: Run the native tests and confirm they fail** — failed with `only valid labels are handed to the app` (StreamHandoffCases.cs:58).

Run: `npm run test:native`
Expected: FAIL on the new `streamReturn`/payload/claim assertions (the current payload has no `subtitles`, and `subtitle-claim` is ignored).

- [x] **Step 3: Implement the cache and protocol**

In `HostController`:

```csharp
private readonly Dictionary<string, string> capturedSubtitles = new(StringComparer.Ordinal);
private int capturedSubtitleBytes;
```

`ReportMessage` routes `"kind":"stream-subtitle"` and `"kind":"subtitle-claim"` before the general `stream-capture`/`stream-claim` checks.

`ReportStreamSubtitle` accepts only when `active`, `mode == HostMode.ProviderActive`, `streamCaptureEnabled`, `documentUrl == providerUrl`, and the generation matches. Parse `label` and `text`; require `text.StartsWith("WEBVTT")` and `text.Length <= 262144`; require a valid label (`Trim()`, 1–64 code points via `EnumerateRunes`, no `char.IsControl`, not `Off`/`Upload` case-insensitively); require no duplicate key, count < 64, and `capturedSubtitleBytes + text.Length <= 4_194_304`. Store the text and add its length to the byte counter.

`ReportStreamCapture` adds `subtitles = capturedSubtitles.Keys.OrderBy(x => x, StringComparer.Ordinal).ToArray()` to the serialized payload.

`ClaimSubtitle` parses `launchId` and `label`; accepts only when not `ProviderMode`, `active`, `IsAppDocument(documentUrl)`, `launchId == streamLaunchId`, and the label exists. It dispatches `new CustomEvent('cinesphere-subtitle',{detail:{label,text}})`. Claims are repeatable. Never remove the cached text on claim.

Clear `capturedSubtitles` and `capturedSubtitleBytes` at the start of `OpenProvider` and in `Dispose`.

- [x] **Step 4: Run the native tests and confirm they pass** — PASS, 887 HTTP integration + 29 native policy checks.

Run: `npm run test:native`
Expected: PASS, including all existing tests.

- [x] **Step 5: Verify static checks** — `check:types`, `lint`, `check:format` all exit 0.

Run: `npm run check:types && npm run lint && npm run check:format`
Expected: all exit 0.

---

### Task 2: Capture subtitles and add the cover script

**Files:**
- Modify: `native/CineSphere.Direct/Host/StreamCapture.cs`.
- Modify: `tests/stream-handoff.test.ts` (use a `scriptSource(name)` helper).
- Create: `tests/browser/stream-capture-script.spec.ts`.

**Interfaces:**
- Produces: extended `StreamCapture.Script`; new `public const string CoverScript`; `scriptSource(name: "Script" | "CoverScript")` in tests.
- Consumes: `window.cinesphereDirect.postMessage` and the Task 1 message kinds.

- [x] **Step 1: Add the script extraction helper and keep the existing playlist test green** — `npx vitest run tests/stream-handoff.test.ts` → 4 passed.

In `tests/stream-handoff.test.ts`, replace the inline extraction with:

```ts
function scriptSource(name: string) {
  const source = readFileSync("native/CineSphere.Direct/Host/StreamCapture.cs", "utf8");
  const marker = `public const string ${name} = @"`;
  const start = source.indexOf(marker);
  if (start < 0) throw new Error(`missing ${name}`);
  const from = start + marker.length;
  const end = source.indexOf('";', from);
  if (end < 0) throw new Error(`unterminated ${name}`);
  return source.slice(from, end).replace(/""/g, '"');
}
```

Use it for `Script` in the existing test. Run: `npx vitest run tests/stream-handoff.test.ts` → PASS.

- [x] **Step 2: Write the failing script tests** — RED: 4 failed (missing `CoverScript`; subtitles never posted), 1 passed.

Create `tests/browser/stream-capture-script.spec.ts` with a fake provider document. The test routes `https://vidsrc.buzz/fake` to HTML containing:

```html
<video></video>
<div id="mSubs">
  <button>Off</button><button>English</button><button>Português (BR)</button>
</div>
<script>
  window.cinesphereDirect = { messages: [], postMessage: function (m) { this.messages.push(JSON.parse(m)); } };
  document.querySelectorAll('#mSubs button').forEach(function (b) {
    if (b.textContent === 'Off') return;
    b.addEventListener('click', function () {
      var t = document.createElement('track');
      t.setAttribute('src', 'api.php?a=sub&lang=' + encodeURIComponent(b.textContent));
      document.querySelector('video').appendChild(t);
    });
  });
  performance.getEntriesByType = function () { return [{ name: 'https://vidsrc.buzz/_stream?id=media' }]; };
</script>
```

Route `https://vidsrc.buzz/_stream**` to a valid media playlist, and `https://vidsrc.buzz/api.php**` to `WEBVTT\n\n00:00:00.000 --> 00:00:02.000\n<lang>\n\n`. Evaluate the extracted `Script` with generation `7`. Assert:

- `stream-subtitle` messages exist for `English` and `Português (BR)`, each text starts with `WEBVTT`.
- The last message is `stream-capture`, and its playlist contains `#EXT-X-ENDLIST`.
- The video has no `<track>` elements (the observer removed them).
- A page without `#mSubs` still posts `stream-capture`.
- One subtitle route returning 404 still posts the other subtitle and then `stream-capture`.
- A subtitle route that never fulfills still posts `stream-capture` within the 12-second budget (allow 15 seconds in the assertion).

Add a cover test: navigate to a fake `https://vidsrc.buzz/cover`, add a video, evaluate `CoverScript(95000)`, assert an element `#cinesphere-stream-cover` exists and the video is muted; evaluate `CoverScript(-1)`, assert the cover is gone and the video is unmuted.

Run: `npx playwright test tests/browser/stream-capture-script.spec.ts --output=/tmp/bigscreen-script-red`
Expected: FAIL — `CoverScript` is missing and the current script posts `stream-capture` before any subtitle.

- [x] **Step 3: Extend the capture script**

After the playlist validation in `StreamCapture.Script`, await `captureSubtitles(generation, state)` (a function declared inside the IIFE) before setting `state.done` and posting `stream-capture`. The helper:

- Returns immediately when `document.getElementById("mSubs")` is absent or has no language buttons.
- Collects up to 64 buttons whose trimmed text is not empty, `Off` or `Upload`.
- Observes the top-level video for added `TRACK` nodes, records `getAttribute("src")` into `pending`, strips `src` and removes the node.
- Clicks each button, waits up to 300 ms for `pending`, and records `{label,url:new URL(pending,document.baseURI).href}`.
- Fetches all URLs with `response.ok` and returns only `{label,text}` where the text starts with `WEBVTT` and is ≤262144 chars.
- Uses an overall 12-second budget (`Math.min(state.deadline, Date.now()+12000)`) and `Promise.race` so hanging fetches cannot prevent the handoff.
- Posts each valid result as `stream-subtitle`, then returns. The outer script posts `stream-capture` even if the helper throws or times out.

Add `CoverScript`:

```csharp
public const string CoverScript = @"(function(remaining){
  if(location.origin!=='https://vidsrc.buzz')return;
  var id='cinesphere-stream-cover';
  var cover=document.getElementById(id);
  if(remaining<=0){if(cover)cover.remove();document.querySelectorAll('video').forEach(function(v){v.muted=false;});return;}
  document.querySelectorAll('video').forEach(function(v){v.muted=true;});
  if(cover||!document.body)return;
  cover=document.createElement('div');cover.id=id;cover.setAttribute('aria-hidden','true');
  cover.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#000;display:flex;align-items:center;justify-content:center;color:#fff;font:600 28px system-ui,sans-serif;pointer-events:none';
  cover.textContent='Loading video…';document.body.appendChild(cover);
})
";
```

- [x] **Step 4: Run the script tests and confirm they pass** — 5 passed (16.0s); `npx vitest run tests/stream-handoff.test.ts` → 4 passed. Ruling: the fake provider page declares `<meta charset="utf-8">`; without it the browser decoded `Português` as Latin-1, a test-fixture defect, not a product defect.

Run: `npx playwright test tests/browser/stream-capture-script.spec.ts --output=/tmp/bigscreen-script-green`
Expected: PASS.

Also run: `npx vitest run tests/stream-handoff.test.ts` → PASS.

---

### Task 3: Inject the cover only for capture-enabled launches

**Files:**
- Modify: `native/CineSphere.Direct/Host/HostController.cs` (`PageLoaded`, provider poll, `OpenProvider`, a `streamCoverUntil` field).
- Test: `native/direct-tests/StreamHandoffCases.cs`.

**Interfaces:**
- Consumes: `StreamCapture.CoverScript` from Task 2.
- Produces: cover evaluation on provider load and every poll while `streamCaptureEnabled`, with a decreasing remaining time; no cover for Cinezo or the VidSrc fallback.

- [x] **Step 1: Write the failing gating checks** — RED: `Sequence contains no matching element` (no cover evaluated).

In the streaming fixture, after `OpenProvider("https://vidsrc.buzz/embed/movie/1?nativeStream=1", "cover-1")` and `PageLoaded`, assert `Surface.Evaluated.Any(x => x.Contains("cinesphere-stream-cover"))`. In a fixture opened without `nativeStream=1` (and one opened at Cinezo), assert no cover script was evaluated. Advance `Now` by 1000 and `Drain`, then assert the evaluated cover call contains a smaller remaining value than 95000.

Run: `npm run test:native`
Expected: FAIL — the host never evaluates the cover.

- [x] **Step 2: Implement the injection**

Add `private long streamCoverUntil;`. In `OpenProvider`, after `streamCaptureEnabled` is computed, set `streamCoverUntil = clock() + 95000`.

In `PageLoaded`, when `streamCaptureEnabled` is true and the loaded URL is the provider URL, evaluate `StreamCapture.CoverScript + "(" + Math.Max(0, streamCoverUntil - clock()) + ")"` before `InspectProvider()`.

In the provider poll branch, before the playback poll, when `streamCaptureEnabled && documentUrl == providerUrl`, evaluate the same cover call. Do not evaluate it for other providers.

- [x] **Step 3: Run the native tests and confirm they pass** — 891 HTTP integration + 29 native checks.

Run: `npm run test:native`
Expected: PASS.

---

### Task 4: App subtitle state, menu, and remote Back

**Files:**
- Modify: `src/types.ts`, `src/features/playback/store.ts`, `src/features/playback/streamReturn.ts`.
- Create: `src/features/playback/useCapturedSubtitles.ts`.
- Modify: `src/features/playback/Player.tsx`, `PlayerControls.tsx`, `PlayerModals.tsx`.
- Modify: `src/styles/features-overlays.css`.
- Test: create `tests/browser/stream-subtitles.spec.ts`.

**Interfaces:**
- Produces: `Source.streamId?: string`, `Source.subtitleLabels?: string[]`; `startCaptured(target, playlist, restart, stream?: {launchId: string; subtitleLabels: string[]})`; `useCapturedSubtitles(source, report)` returning `{selected, vttUrl, claim}`; `player-subtitles` opens the modal for captured streams; `cinesphere-subtitle` handling.
- Consumes: the `cinesphere-stream` payload `subtitles` array and the `subtitle-claim` message from Task 1.

- [x] **Step 1: Write the failing browser test** — RED: `toBeEnabled()` failed; the button was disabled.

Create `tests/browser/stream-subtitles.spec.ts`. Use `asDirectHost(page)`, route `/tv/provider`, `/tv/status`, `/tv/commands` as in `stream-handoff.spec.ts`, and route `https://segment.example.com/**` with a handler that never fulfills (leave the request pending). Install a fake bridge:

```ts
(window as any).cinesphereDirect = {
  postMessage(text: string) {
    const message = JSON.parse(text);
    if (message.kind === "stream-claim")
      window.dispatchEvent(new CustomEvent("cinesphere-stream", { detail: {
        launchId: "stream-subs",
        base: "https://vidsrc.buzz/_stream?id=1",
        playlist: "#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:10,\nhttps://segment.example.com/1.ts\n#EXT-X-ENDLIST",
        subtitles: ["English", "Português (BR)"],
      }}));
    if (message.kind === "subtitle-claim") {
      (window as any).subtitleClaim = message;
      setTimeout(() => window.dispatchEvent(new CustomEvent("cinesphere-subtitle", {
        detail: { label: message.label, text: "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nHello from VidSrc\n\n" },
      })), 0);
    }
  },
};
```

Seed `cinesphere-stream-target` and `cinesphere-player-return` exactly as the existing stream-handoff test, then navigate to `/?playerReturn=1&streamReturn=1`. Reveal controls if needed. Assert:

- The player page is visible and no "Playback interrupted" dialog is shown.
- The subtitles button is enabled and reads `Subtitles off`; `video.textTracks.length === 0`.
- Opening the button shows a dialog named `Subtitles` with `Off`, `English`, `Português (BR)`, and focus starts on `Off`.
- Selecting `English` records `{kind:"subtitle-claim",launchId:"stream-subs",label:"English"}` and a track labeled `English` with a cue containing `Hello from VidSrc`.
- Reopening and selecting `Off` removes the track; `aria-pressed` becomes false.
- Opening the menu and pressing `Escape` closes only the dialog, leaves the player page visible, and focuses `[data-focus="player-subtitles"]`.

Run: `npx playwright test tests/browser/stream-subtitles.spec.ts --output=/tmp/bigscreen-subtitles-red`
Expected: FAIL — the button is disabled and no dialog exists.

- [x] **Step 2: Add session-only stream metadata**

In `types.ts`:

```ts
export interface Source {
  /** Session-only captured HLS; never persisted as a source. */
  playlist?: string;
  /** Session-only launch id for captured subtitle claims. */
  streamId?: string;
  /** Session-only labels captured with the playlist. */
  subtitleLabels?: string[];
  key: string;
  url: string;
  subtitleUrl?: string;
}
```

In `store.ts`, change `startCaptured` to accept the optional stream metadata and copy `streamId`/`subtitleLabels` into the source. In `streamReturn.ts`, validate the payload's `subtitles` array (strings, non-empty, ≤64 long, at most 64 entries) and pass `{launchId: saved.launchId, subtitleLabels}` to `startCaptured`.

- [x] **Step 3: Implement the claim hook**

Create `useCapturedSubtitles.ts`:

```ts
export function useCapturedSubtitles(
  source: Source,
  report: (message: string) => void,
): { selected: string | null; vttUrl: string | null; claim: (label: string | null) => void };
```

It listens for `cinesphere-subtitle`, accepts only a detail whose `label` matches the pending label and whose `text` starts with `WEBVTT`, revokes the previous Blob URL, and creates `URL.createObjectURL(new Blob([text], {type: "text/vtt"}))`. `claim(label)` posts `{kind:"subtitle-claim",launchId:source.streamId,label}`; `claim(null)` clears the track. A 10-second timer calls `report("That subtitle could not be loaded. Choose it again or open VidSrc.")` if the label never arrives. Revoke the URL on unmount.

- [x] **Step 4: Wire the menu into the player**

In `Player.tsx`:

- `const captured = Boolean(source.playlist);`
- `const [subtitles, setSubtitles] = useState(captured ? false : preferences.subtitles);`
- `const capturedSubtitle = useCapturedSubtitles(source, report);`
- `const [subtitleMenuOpen, setSubtitleMenuOpen] = useState(false);`
- Render the captured track when `capturedSubtitle.vttUrl` is set:

```tsx
{capturedSubtitle.vttUrl && (
  <track
    kind="subtitles"
    src={capturedSubtitle.vttUrl}
    srcLang="en"
    label={capturedSubtitle.selected ?? "Captured subtitles"}
    default
  />
)}
```

- `onToggleSubtitles` becomes: if `captured && source.subtitleLabels?.length`, `setSubtitleMenuOpen(true)`; else toggle the local preference.
- `chooseSubtitle(label)` sets `subtitles` true/false, calls `capturedSubtitle.claim(label)`, and closes the menu.
- Pass `capturedSubtitles={source.subtitleLabels}` and `onOpenSubtitles` to `PlayerControls`; pass the menu state to `PlayerModals`.

In `PlayerControls.tsx`, enable the subtitle button when either `source.subtitleUrl` or captured labels exist; use `aria-haspopup="dialog"` and call `onOpenSubtitles` for captured streams.

In `PlayerModals.tsx`, add a `SubtitleMenu` component rendered when open. Use the existing `Modal` with `label="Subtitles"`, focus `subtitle-off` or `subtitle-option-<index>`, and buttons for `Off` plus each label (data-focus IDs `subtitle-off` and `subtitle-option-0…`). Add a capture-phase `keydown` listener that handles Back via `isBackKey`, calls `preventDefault()` and `stopImmediatePropagation()`, and closes the menu. The `Modal` cleanup restores focus to the subtitle button.

Add `.subtitle-options` styling in `features-overlays.css`: a wrapping flex/grid list with `gap`, `max-height: 60vh`, and `overflow-y: auto`; let existing `.button:focus` provide the focus style.

- [x] **Step 5: Run the browser tests** — 3 passed (subtitle menu 1, stream handoff 2).

Run: `npx playwright test tests/browser/stream-subtitles.spec.ts --output=/tmp/bigscreen-subtitles-green`
Expected: PASS.

Run the existing stream handoff test: `npx playwright test tests/browser/stream-handoff.spec.ts --output=/tmp/bigscreen-stream-handoff-green`
Expected: PASS.

- [x] **Step 6: Run type, lint, and format checks** — all exit 0.

Run: `npm run check:types && npm run lint && npm run check:format`
Expected: all exit 0.

---

### Task 5: Documentation, full verification, and install

**Files:**
- Modify: `docs/backlog.md` item 11.
- Modify: `docs/superpowers/specs/2026-11-07-vidsrc-subtitles-cover-design.md` (status/evidence).
- Modify: `docs/reviews/2026-11-07-vidsrc-stream-investigation.md` (implementation evidence).

- [x] **Step 1: Run the full suite** — `npm run check` exit 0: 222 unit, 158 browser, 58 Direct-host, 891 HTTP integration, 29 native checks.

Run: `npm run check`
Expected: exit 0; record the exact counts for unit, browser, Direct-host, HTTP integration and native checks.

- [x] **Step 2: Update the records**

Record the capture bounds, cover gating, default-off behavior, the exact test counts, and that the segment proxy remains unimplemented. State that physical subtitle switching, hiding, audio and the *Odyssey* title remain unsigned. Do not mark any provider/TV acceptance as passed.

- [x] **Step 3: Build and sign without deploying** — exit 0; build `640fed7eedd4b353`.

Run:

```sh
TIZEN_CLI=/Users/hammeradam/tizen-studio/tools/ide/bin/tizen \
SDB_CLI=/Users/hammeradam/tizen-studio/tools/sdb \
npm run build:tv -- --no-deploy
```

Expected: exit 0 and a signed package under `artifacts/tv-update/`.

- [x] **Step 4: Install without launching** — `Tizen application is successfully installed.`; `sdb shell` returned no output, so no remote process check; no launch command was run.

Run:

```sh
/Users/hammeradam/tizen-studio/tools/ide/bin/tizen install \
  -n "$PWD/artifacts/tv-update/CineSphere-Direct-0.1.0-signed.tpk" \
  -t QE65S90FATXXH
```

Expected: `Tizen application is successfully installed.` Do not run the app. Confirm no `cinesphere` process was started.

- [x] **Step 5: Final diff check** — exit 0.

Run: `git diff --check`
Expected: exit 0.

### Task 6: Final review fixes

A fresh review returned ready to merge with fixes: 2 Important, 14 Minor, no
Critical.

- [x] **Step 1: Make cover expiry one-shot** — added `streamCoverExpired` and
  an `ApplyCover()` helper in `HostController`; the host evaluates the expired
  cover once and then stops injecting it, so a muted provider fallback cannot
  stay muted forever. New native check `the expired cover is not re-evaluated
  every poll` passes.
- [x] **Step 2: Cover switching and Blob revocation** — `stream-subtitles.spec.ts`
  spies `URL.revokeObjectURL`, switches English → Português (exactly one track
  with the new label and cues, first Blob URL revoked), then Off (no tracks,
  second URL revoked). The captured `<track>` is keyed by its Blob URL.
- [x] **Step 3: Re-run verification** — 222 unit, 158 browser, 58 Direct-host,
  893 HTTP integration and 29 native checks pass. The first full browser pass
  hit an unrelated focus flake in `ui-refinement.spec.ts:268`; that spec passed
  in isolation and the re-run browser suite was 158/158. Signed build
  `70fc7a55a3328516` was installed with `tizen install` and not launched.
- [x] **Step 4: Fix doc drift** — the design spec now states 12 seconds and
  95 seconds with one-shot expiry, and the backlog no longer says implementation
  has not started.
- Deferred minors recorded in the review ledger: preference-on default-off
  test, vacuous subtitle origin test, no host-level 95-second removal assertion,
  `ClaimSubtitle` message-size cap, modal stacking with error/ended, claim
  timeout leaving "Subtitles on", slow-language mislabelling, `captureSubtitles`
  parameter naming, hard-coded `srcLang="en"`, dead captured branch in
  `toggleSubtitles`, UTF-16 label bound, narrow pre-load mute window, and the
  duplicate `scriptSource` helper.

---

### Follow-up fixes after merge (2026-11-07)

- [x] Subtitle capture opens the provider's lazily built menu (`#bSubs`) and
  waits for the language list before enumerating. Evidence: a live-page probe
  captured 35 real `WEBVTT` tracks; `stream-capture-script.spec.ts` gained a
  lazy-menu case. Signed build `ca5b7cbc23c3c4aa`.
- [x] The host raises a native `Loading video…` cover before loading a
  capture-enabled provider and lowers it on return, page error or 95-second
  expiry, so the provider never paints first. Evidence: native ordering,
  lifetime and gating checks; 900 HTTP integration checks; signed build
  `51f73b4a4de72d9e` installed and not launched.

## Self-Review Notes

- Spec coverage: subtitle capture (Task 2), host cache/claim (Task 1), menu/default-off/Back (Task 4), cover and gating/expiry (Tasks 2–3), proxy plan (design doc only), verification (Task 5).
- The segment proxy is explicitly not implemented.
- No task persists subtitle text or stream URLs; the host cache is memory-only and cleared on provider open/dispose.
- Tests cover the no-menu, failed-fetch, hung-fetch, timeout fallback, invalid-label, wrong-launch, provider-document, repeat-claim, and Back behaviors named in Review Focus.
- Types and names used across tasks: `streamId`, `subtitleLabels`, `useCapturedSubtitles`, `subtitle-off`, `subtitle-option-<index>`, `cinesphere-subtitle`, `stream-subtitle`, `subtitle-claim`, `cinesphere-stream-cover`.
