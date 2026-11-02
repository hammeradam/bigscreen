# Phone Persistent Pairing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A remembered phone reconnects silently after tab closes and TV app restarts for 30 days of inactivity, with Forget/Revoke on both sides.

**Architecture:** The phone keeps its token in `localStorage`; the TV persists one approved session record in app data. `RemoteSession` loads it at startup, slides its expiry on use, answers `503 sleeping` while the app is paused (except a valid Disconnect), and clears the record on revoke. The Settings phone area gains Forget and a security note.

**Tech Stack:** .NET 6 native host, React 18 + TypeScript phone, Vitest/Playwright.

**Spec:** `docs/superpowers/specs/2026-11-02-phone-persistent-pairing-design.md`

## Global Constraints

- 30-day sliding expiry; touch writes at most once per hour.
- Silent reconnect; no TV confirmation.
- `localStorage` on the phone, migrating an open tab's `sessionStorage`.
- One atomic JSON record in TV app data; the token never enters the journal, logs, `/tv/status`, or `/api/state`.
- A paused app answers `503 {"error":"sleeping"}` for every authorized route except `POST /api/disconnect`.
- Pausing keeps the session but still clears pending pairing, the challenge, queues, launches and exit.
- `POST /tv/disconnect` is the single TV revoke path.
- Protocol stays version 4. Work stays on `main`; commit only when the user asks.
- Existing suites stay green.

## Review Focus

1. A paused TV must not cause the phone to discard its token.
2. A valid Disconnect must be honored while the TV is paused.
3. An expired or forgotten record must never authorize a request.
4. A second pairing must invalidate the first token.
5. A corrupt or unreadable store file must not prevent startup or pairing.

---

### Task 1: Session store and lifecycle

**Files:**
- Create: `native/CineSphere.Direct/Remote/PhoneSessionStore.cs`
- Modify: `native/CineSphere.Direct/Remote/RemoteSession.cs`, `RemoteServer.cs`, `Program.cs`
- Modify: `native/direct-tests/DirectFixture.cs`, `ProtocolCases.cs`
- Create: `native/direct-tests/SessionCases.cs`; modify `native/direct-tests/Program.cs`, `Direct.Tests.csproj`

**Interfaces:**
- Produces:

```csharp
public sealed record PhoneSessionRecord(string Token, string Name, long LastUsed);
public interface IPhoneSessionStore {
    PhoneSessionRecord? Load();
    void Save(PhoneSessionRecord record);
    void Clear();
}
public sealed class JsonPhoneSessionStore : IPhoneSessionStore {
    public JsonPhoneSessionStore(string directory);
}
```

- `RemoteSession` constructor appends `IPhoneSessionStore? store = null`; add `bool IsPaired(string? authorization)`, `bool Active`, and `void Touch()`.
- `RemoteServer` constructor appends `IPhoneSessionStore? store = null`; `Program.cs` passes `new JsonPhoneSessionStore(DirectoryInfo.Data)`.
- `DirectFixture` accepts a store.

- [ ] **Step 1: Write failing session tests**

Create `SessionCases.Run(check)` with a mutable clock, a fake store, and HTTP fixtures:

```csharp
// pair, then build a new fixture sharing the store
var first = new DirectFixture(clock: () => now, store: store);
var token = await first.Pair(check);
first.Dispose();
var second = new DirectFixture(clock: () => now, store: store);
check((await Get("/tv/status")).paired, "a stored session survives a restart");
check((await Get("/api/state", token)).IsSuccessStatusCode, "the stored token still authorizes");
// expiry
now = now.AddDays(31);
var expired = new DirectFixture(clock: () => now, store: store);
check(!expired.Paired(), "an expired record is not restored");
// revoke
await Post("/api/disconnect", token);
check(store.Record == null, "revoke clears the stored record");
// paused
server.SetActive(false);
check((await Get("/api/state", token)).StatusCode == 503, "a paused app answers 503 for a valid token");
check((await Get("/api/state", "wrong")).StatusCode == 401, "a paused app still rejects a wrong token");
check((await Post("/api/disconnect", token)).IsSuccessStatusCode, "a paused app honors Disconnect");
// second pairing replaces
// touch writes at most hourly
```

Add corrupt-file cases for `JsonPhoneSessionStore` (garbage and oversized content return null, no throw) and hourly `Touch` behavior.

- [ ] **Step 2: Run and watch it fail**

Run: `.local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj`
Expected: FAIL, the store types do not exist.

- [ ] **Step 3: Implement the store and session lifecycle**

- `JsonPhoneSessionStore`: path `<directory>/phone-session.json`; write to `.tmp` then `File.Move(..., true)`; skip files over 4096 bytes; `Load` returns null on any parse/IO error; `Clear` deletes if present.
- `RemoteSession`: constants `sessionLifetime = TimeSpan.FromDays(30)`, `touchInterval = TimeSpan.FromHours(1)`. Constructor loads a valid record (`now - LastUsed <= lifetime`), otherwise calls `Clear`. `Approve` saves `{token, name, now}`. `Touch` when paired, active, and `now - lastUsed >= 1h` updates and saves. `Revoke` clears the token/name and the store. `SetActive(false)` keeps the token/name and the record but performs the existing cleanup (reject pending, clear challenge, app/native queues, launches, exit, mode app, playback null). Auth split: `IsPaired` checks the bearer only; `Active` exposes the flag; `RouteApi` validates the bearer first, then returns `503 {"error":"sleeping"}` when inactive except for `POST /api/disconnect`; the catalog route uses `IsPaired` then `Active`.
- `ProtocolCases` hide assertions change: `/api/state` while paused is 503, and the session is not revoked.

- [ ] **Step 4: Run native tests**

Expected: PASS with the new session cases and existing checks.

---

### Task 2: Phone storage and paused handling

**Files:**
- Modify: `src/phone/core/transport.ts`, `src/phone/useRemote.ts`, `src/phone/App.tsx`
- Test: `tests/direct/phone.spec.ts`

**Interfaces:**
- Produces: `loadToken`/`saveToken` using `localStorage`, migrating `sessionStorage`; a transport error mapping for 503 `{"error":"sleeping"}` to "The TV app is paused. Open CineSphere on the TV." with `status: 503`, `reconnect: false`.
- The phone's Disconnect control is enabled whenever controls are visible.

- [ ] **Step 1: Write failing Direct tests**

- A phone context that seeds `localStorage` with "fixture-session" (and no pairing flow) shows "Connected to your TV" and a hidden `#pairing`.
- An `/api/state` 503 `{"error":"sleeping"}` shows the paused message, keeps the stored token, and leaves Disconnect enabled.
- Clicking Disconnect clears `localStorage` (mock `/api/disconnect`).
- Reloading the page after pairing keeps the connection (no pairing form).

- [ ] **Step 2: Run and watch them fail**

Run: `npx playwright test --config playwright.direct.config.ts -g "remembers|paused|disconnect clears"`
Expected: failures for the missing behavior.

- [ ] **Step 3: Implement storage and the paused state**

- `transport.ts`: read `localStorage` first, else migrate `sessionStorage`; `saveToken` writes `localStorage` and clears the old key; map 503 sleeping to the paused message (keep the token).
- `App.tsx`: remove the Disconnect button's `disabled` gate so it stays available while reconnecting.
- `useRemote`: no token clearing on non-auth failures (already true); keep polling.

- [ ] **Step 4: Run the phone tests**

Expected: PASS.

---

### Task 3: TV Forget control and security note

**Files:**
- Modify: `src/features/phone/PhoneConnectButton.tsx`, `src/features/settings/PlaybackSettings.tsx`
- Test: `tests/direct/phone.spec.ts`

**Interfaces:**
- When `status.paired`, render a **Forget phone** button that calls `POST /tv/disconnect` via `directRequest`, plus a note: "A remembered phone keeps access until forgotten. This connection is unencrypted local HTTP."

- [ ] **Step 1: Write the failing test**

After `connect()`, open Settings, expect the note and **Forget phone**, click it, and expect the phone to return to the pairing form within a poll interval. Run it and watch it fail.

- [ ] **Step 2: Implement the control**

Add the button and note to `PhoneConnectButton` (rendered where it already is), calling `/tv/disconnect`; the status poll reflects `paired: false` and the phone's next poll returns 401.

- [ ] **Step 3: Run the Direct suite**

Expected: PASS.

---

### Task 4: Documentation, verification and install

**Files:**
- Modify: `README.md`, `docs/direct-phone.md`, `docs/direct-phone-ideas.md`, `docs/reviews/2026-10-30-device-validation.md`

- [ ] **Step 1: Update docs**

`direct-phone.md`: replace the "hiding revokes pairing" paragraph with the remembered-pairing behavior, 30-day expiry, paused 503, and both forget paths. `direct-phone-ideas.md`: mark Persistent pairing implemented with limits. README: mention remembered pairing. Validation record: counts and install.

- [ ] **Step 2: Full verification**

Run sequentially: `npm run check:types && npm run lint && npm run check:format && npm test && npm run test:direct && npm run test:native`.
Expected: all pass, with any pre-existing browser failures reported separately.

- [ ] **Step 3: Build, sign and install**

`npm run build:direct`; sign with `bigscreen`; install; launch; verify `/tv/status` health, then confirm a paired phone reconnects after a reload without the pairing form.

- [ ] **Step 4: Report**

Summarize the persistence model, the 30-day expiry, the paused behavior, the two forget paths, and verification counts.
