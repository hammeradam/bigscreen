# Phone Browse and Cast Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the phone search the TV's catalog, open a title, and play or open it on the TV using the TV's watch progress.

**Architecture:** A native catalog proxy serves phone endpoints using a TMDB token the app hands over over the rooted JS channel, with progress keys published by the app and stored in memory. A new validated `cast` app command carries only type/id/season/episode; the TV app resolves the media and episode and calls its existing playback controller.

**Tech Stack:** React 18 + TypeScript phone app, .NET 6 native host, TMDB, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-02-phone-browse-cast-design.md`

## Global Constraints

- Protocol version becomes 4. The `cast` command is accepted only in app mode.
- The phone never receives the TMDB token, field values or arbitrary URLs.
- Token and progress messages are accepted only while the host is in app mode.
- The token is never journaled, logged, or returned by `/tv/status` or `/api/state`.
- Progress uses the app's effective watched state and replaces the host snapshot.
- Episode lists are fetched per season; title details never embeds them.
- Cached metadata is merged with live progress per request.
- Cast failures reach the phone through a `notice` returned once by `/api/state`.
- Work stays on `main`; commit only when the user asks.
- Existing suites stay green.

## Review Focus

1. A provider page calling `window.cinesphereDirect.postMessage` must not change the token or progress.
2. The TMDB token must never appear in `/tv/status`, `/api/state`, or the journal's `nativeInput`.
3. `cast` must be rejected in provider mode and for invalid ids, actions, seasons or episodes.
4. The default episode must resume the latest in-progress episode, else the next unwatched after it, never restarting at season 1 when later progress exists.
5. A failed season fetch must leave title details usable with an error, not break the screen.

---

### Task 1: Protocol v4 and the cast command

**Files:**
- Modify: `native/CineSphere.Direct/Remote/RemoteProtocol.cs`
- Modify: `src/platform/directProtocol.ts`
- Modify: `tests/phone-controller.test.ts`, `tests/phone-state.test.ts`, `tests/browser/phone-commands.spec.ts`, `tests/browser/direct-cursor.spec.ts`, `tests/direct/phone.spec.ts`
- Test: `native/direct-tests/ProtocolCases.cs`

**Interfaces:**
- Produces: `RemoteProtocol.Version = 4`; `RemoteCommand` (C#) gains `string? Action`, `string? TitleType`, `long? TitleId`, `int? Season`, `int? Episode`; the TS `RemoteCommand` gains `action?`, `titleType?`, `titleId?`, `season?`, `episode?`; `directProtocolVersion = 4`.

- [ ] **Step 1: Write the failing native cast tests**

In `ProtocolCases.cs`, add `CastCommand(check)` and call it from `Run`. Pair a session and assert, in app mode:

```csharp
check(Accepted(moviePlay), "app mode accepts a movie cast");
check(Accepted(tvPlay), "app mode accepts a tv cast with an episode");
check(Accepted(tvOpen), "app mode accepts a tv open without an episode");
check((await Send("/api/command", new { type = "cast", action = "play", titleType = "tv", titleId = 7, hostRevision = revision }, token)).StatusCode == HttpStatusCode.BadRequest, "a tv play without an episode is rejected");
check(... action = "eject" ... == BadRequest, "an unknown cast action is rejected");
check(... titleId = 0 ... == BadRequest, "a non-positive title id is rejected");
check(... season = 0 ... == BadRequest, "a non-positive season is rejected");
```

Then `server.UpdateProviderState("Provider")` and assert `BadRequest` for a valid cast, "provider mode rejects a cast".

- [ ] **Step 2: Run it and watch it fail**

Run: `.local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj`
Expected: FAIL on "app mode accepts a movie cast" (cast rejected).

- [ ] **Step 3: Implement the protocol change**

In `RemoteProtocol.cs` add the five fields and:

```csharp
bool cast = command.Type == "cast"
    && command.Action is "play" or "open"
    && command.TitleType is "movie" or "tv"
    && command.TitleId is long titleId && titleId is >= 1 and <= 1_000_000_000
    && (command.Season is null || command.Season is >= 1 and <= 1000)
    && (command.Episode is null || command.Episode is >= 1 and <= 1000)
    && (command.TitleType == "movie" || command.Action == "open" || (command.Season != null && command.Episode != null))
    && (command.TitleType == "tv" || (command.Season == null && command.Episode == null));
```

Accept `cast` only in the app branch, set `Version = 4`, and drop the new fields when the type is not `cast`. Update `directProtocolVersion` to 4 and the shared `RemoteCommand` type. Update the protocol-version fixtures from 3 to 4 in the listed test files.

- [ ] **Step 4: Run the native tests**

Expected: PASS with the new cast checks.

- [ ] **Step 5: Run unit and Direct tests**

Run: `npm test` and `npm run test:direct`
Expected: all pass with version 4 fixtures.

---

### Task 2: Token, progress and notice handover

**Files:**
- Modify: `native/CineSphere.Direct/Host/HostPorts.cs`, `Host/HostController.cs`
- Modify: `native/CineSphere.Direct/Remote/RemoteSession.cs`, `RemoteServer.cs`
- Modify: `src/features/phone/controller.ts`
- Test: `native/direct-tests/HostCases.cs`, `native/direct-tests/ProtocolCases.cs`

**Interfaces:**
- Produces: `HostCatalogAuth(string Token, string Language)` and `HostProgressEntry(string Key, bool Watched, long UpdatedAt)` records; `IHostRemote.SetCatalogAuth(HostCatalogAuth?)`, `IHostRemote.SetProgress(IReadOnlyList<HostProgressEntry>)`.
- Produces: `RemoteSession.CatalogAuth` and `RemoteSession.Progress` getters; `/api/state` returns a one-shot `notice`.
- Produces: `setPhoneNotice(message: string)` exported from `src/features/phone/controller.ts`; `remoteState()` includes and consumes it.

- [ ] **Step 1: Write the failing host message tests**

In `HostCases.Run`, after the provider checks:

```csharp
f.Host.ReportMessage("{\"kind\":\"catalog-token\",\"token\":\"tmdb-token\",\"language\":\"en-US\"}");
check(f.Remote.CatalogAuth!.Token == "tmdb-token", "the app can publish the catalog token");
f.Host.ReportMessage("{\"kind\":\"progress\",\"entries\":[{\"key\":\"tv:5:1:2\",\"watched\":true,\"updatedAt\":10}]}");
check(f.Remote.Progress.Count == 1 && f.Remote.Progress[0].Key == "tv:5:1:2", "the app can publish progress");
```

Add gating: open a provider, send both messages, assert `CatalogAuth`/`Progress` keep their app-mode values, "provider pages cannot publish the catalog token or progress". Add a malformed-entry message and assert it is dropped.

In `ProtocolCases.ProviderPlayback`, assert `/api/state` notice behavior: POST `/tv/state` with `notice: "Cast failed"` (app mode), then `GET /api/state` returns `"Cast failed"`, and the next GET returns `""`.

- [ ] **Step 2: Run and watch it fail**

Expected: FAIL, `ReportMessage` does not route these kinds.

- [ ] **Step 3: Implement routing and storage**

- `HostController.ReportMessage`: parse `kind`; for `"catalog-token"` and `"progress"`, require `!ProviderMode`, validate (token ≤ 4096, language ≤ 16, ≤ 500 entries, key matches `^(movie|tv):[1-9]\d*(?::[1-9]\d*:[1-9]\d*)?$`, finite non-negative `updatedAt`), then call the remote. Never pass these messages to `ReportFocus`.
- `RemoteSession`: fields `HostCatalogAuth? catalogAuth` and `IReadOnlyList<HostProgressEntry> progress`; setters under the lock; getters for readers. Entering provider mode does not clear them; the provider page simply cannot write new values.
- `UpdateAppState`: parse `notice` (string, ≤ 200) into a one-shot field; `/api/state` returns it and clears it under one lock.
- `RemoteServer`: forward the new `IHostRemote` methods.
- `src/features/phone/controller.ts`: module-level notice + `setPhoneNotice`; `remoteState()` returns it and resets it.

- [ ] **Step 4: Run native tests**

Expected: PASS with the new checks; `/tv/status` and `/api/state` still contain no token.

---

### Task 3: Native catalog proxy and phone routes

**Files:**
- Create: `native/CineSphere.Direct/Catalog/Catalog.cs` (DTOs and `ICatalogSource`)
- Create: `native/CineSphere.Direct/Catalog/TmdbCatalog.cs`
- Modify: `native/CineSphere.Direct/RemoteServer.cs`, `Remote/RemoteSession.cs` (`IsAuthorized`)
- Create: `native/direct-tests/CatalogCases.cs`; modify `native/direct-tests/Program.cs`, `DirectFixture.cs`

**Interfaces:**
- Produces:

```csharp
public sealed record CatalogSummary(string Type, long Id, string Title, int? Year, string? Poster, double? Rating);
public sealed record CatalogSeason(int Number, string Name, int EpisodeCount);
public sealed record CatalogEpisode(int Season, int Number, string Title, string? AirDate, int? Runtime);
public sealed record CatalogDetails(CatalogSummary Summary, string? Overview, string[] Genres, int? Runtime, CatalogSeason[] Seasons);
public interface ICatalogSource : IDisposable {
    Task<CatalogSummary[]> TrendingAsync(string language, CancellationToken ct);
    Task<CatalogSummary[]> SearchAsync(string query, string language, CancellationToken ct);
    Task<CatalogDetails?> TitleAsync(string type, long id, string language, CancellationToken ct);
    Task<CatalogEpisode[]?> SeasonAsync(string type, long id, int season, string language, CancellationToken ct);
}
```

- `RemoteServer` constructor gains an optional `ICatalogSource? catalog`; `RemoteSession.IsAuthorized(string? authorization)` returns whether the Bearer matches an active session.

- [ ] **Step 1: Write failing catalog route tests**

In `CatalogCases`, build a `DirectFixture` with a fake `ICatalogSource`, pair, and assert:

```csharp
check((await Send("/api/catalog/search?q=alien")).StatusCode == HttpStatusCode.Unauthorized, "catalog needs the phone session");
// with token:
check(results.results[0].title == "Alien", "search maps to title summaries");
check((await Send("/api/catalog/search?q=")).StatusCode == HttpStatusCode.BadRequest, "an empty query is rejected");
check((await Send("/api/catalog/title?type=book&id=1", token)).StatusCode == HttpStatusCode.BadRequest, "an unknown title type is rejected");
server.ReportProgress(new[] { new HostProgressEntry("movie:1", true, 5) });
check(state.progress["movie:1"].watched, "title details carry progress marks");
check((await Send("/api/catalog/trending", token: null)).StatusCode == HttpStatusCode.Unauthorized, ...);
server.SetCatalogAuth(null);
check((await Send("/api/catalog/trending", token)).StatusCode == HttpStatusCode.Conflict, "no token yields the catalog error");
```

- [ ] **Step 2: Run and watch it fail**

Expected: FAIL, routes are 404.

- [ ] **Step 3: Implement the proxy and routes**

- `TmdbCatalog`: `HttpClient` with a Bearer Authorization header; endpoints `/trending/all/week`, `/search/multi`, `/movie/{id}`, `/tv/{id}`, `/tv/{id}/season/{n}`; map to the records; treat TMDB failures as exceptions. Caches keyed by language with 60 s (lists) and 300 s (details/season) TTLs.
- `RemoteServer`: for `GET /api/catalog/*`, require `session.IsAuthorized`, return 409 when `session.CatalogAuth` is null/empty, validate query/type/id/season, call the source, merge `session.Progress` into `CatalogDetails` as `progress`, and map exceptions to 502. JSON uses the existing web options, so record properties serialize camelCase.
- `RemoteSession`: `IsAuthorized`, progress/auth getters.

- [ ] **Step 4: Run native tests**

Expected: PASS, including the existing 474 checks.

---

### Task 4: App cast handling and handover publishing

**Files:**
- Create: `src/platform/nativeBridge.ts`
- Create: `src/features/phone/handover.ts`
- Modify: `src/app/useRemoteCommandChannel.ts`, `src/features/phone/controller.ts`, `src/App.tsx`
- Test: `tests/phone-handover.test.ts`

**Interfaces:**
- Produces: `postNativeMessage(value: unknown)` (no-op outside Direct); `catalogTokenMessage(token, language)` and `progressMessage(progress)` returning JSON strings; `applyRemoteCommand(command, cast?)` where `cast` is `(command: RemoteCommand) => void`; `useRemoteCommandChannel({ ..., onCast })`.
- Produces: App effects publishing token/language and progress, and a cast handler that opens details or calls `controller.requestPlay({ media, episode }, preferences.playbackProvider)`.

- [ ] **Step 1: Write the failing handover tests**

```ts
it("publishes effective watched state", () => {
  const message = JSON.parse(progressMessage([
    { key: "tv:5:1:2", watched: false, seconds: 100, duration: 100, updatedAt: 1, media: {...} },
  ]));
  expect(message).toEqual({ kind: "progress", entries: [{ key: "tv:5:1:2", watched: true, updatedAt: 1 }] });
});
it("caps progress entries at 500", ...);
it("builds the token message with the language", ...);
it("omits non-progress fields", ...); // no media/title in the payload
```

Use `isWatched` semantics from `src/lib/progress.ts`; build fixtures so a near-end entry is watched.

- [ ] **Step 2: Run and watch it fail**

Run: `npx vitest run tests/phone-handover.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement publishing and the cast path**

- `handover.ts`: builders using `isWatched`; entries sorted newest first, capped at 500; keys only.
- `App.tsx`: effects post token (`preferences.token`, `preferences.language`) and progress via `postNativeMessage`; `handleCast` fetches details with the existing query client, navigates for `open` (with `initialSeason`), or for `play` fetches the season with `seasonQuery`, finds the episode number, and calls `controller.requestPlay`. On failure call `setPhoneNotice(...)`.
- `useRemoteCommandChannel` + `applyRemoteCommand`: route `cast` to the handler and keep key handling unchanged.

- [ ] **Step 4: Run unit and lint checks**

Run: `npm test && npm run check:types && npm run lint`
Expected: pass.

---

### Task 5: Phone Browse UI

**Files:**
- Create: `src/phone/core/catalog.ts`, `src/phone/core/continue.ts`
- Create: `src/phone/components/Browse.tsx`, `BrowseDetails.tsx`
- Modify: `src/phone/App.tsx`, `src/phone/useRemote.ts`, `src/phone/phone.css`
- Test: `tests/phone-browse.test.ts`, `tests/direct/phone.spec.ts`

**Interfaces:**
- Produces: `searchCatalog(query)`, `trendingCatalog()`, `titleDetails(type, id)`, `seasonEpisodes(type, id, season)` returning the shared catalog types; `defaultEpisode(keys, episodes)` returning `{ season, number } | null`; Browse state in App with a Remote/Browse switch.

- [ ] **Step 1: Write the failing unit test for the default episode**

```ts
it("resumes an in-progress episode", () => {
  expect(defaultEpisode({ "tv:5:1:2": { watched: false, updatedAt: 2 } }, seasonOne))
    .toEqual({ season: 1, number: 2 });
});
it("skips watched episodes after the latest entry", ...); // latest S1E2 watched -> S1E3
it("returns null when everything is watched", ...);
it("ignores future-dated episodes", ...);
```

Rule: take the key with the greatest `updatedAt`; if `watched` is false return it; otherwise return the first later episode with `watched` false and `airDate` absent or not in the future.

- [ ] **Step 2: Run and watch it fail**

Run: `npx vitest run tests/phone-browse.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement the catalog client, helper and screens**

- `catalog.ts`: typed `request` wrappers for the four endpoints; map to `TitleSummary`, `TitleDetails`, `EpisodeSummary`.
- `continue.ts`: the rule above.
- `Browse.tsx`: search input (debounced 300 ms, min 2 chars), "Popular now" when empty, result list, details selection. `BrowseDetails.tsx`: metadata, season selector, episode list with watched badges, default selection, "Play on TV"/"Open on TV" buttons, provider-mode disable, catalog 409 message.
- `useRemote.ts`: add `cast(action, type, id, season?, episode?)` using the command queue; cast is only called from Browse.
- `App.tsx`: Remote/Browse switch in the header; Browse replaces the controls section while keeping polling alive; `#error` shows a returned notice.

- [ ] **Step 4: Add the Direct phone tests**

Using `openMockPhone` plus `phone.route("**/api/catalog/**", ...)`:

```ts
test("browse searches and casts a movie", ...);   // asserts /api/command body { type: "cast", action: "play", titleType: "movie", titleId }
test("browse opens a show with its default episode", ...); // asserts season/episode from progress keys
test("browse is disabled while the TV is in the player", ...);
test("a season fetch failure leaves the details usable", ...);
```

Then one real-host test with `connect()`: mock the phone catalog endpoints, click "Open on TV" for a movie, and assert the TV reaches the details screen (`[data-focus="details-play"]` visible).

- [ ] **Step 5: Run unit and Direct suites**

Run: `npm test && npm run test:direct`
Expected: pass.

---

### Task 6: Documentation, verification and install

**Files:**
- Modify: `README.md`, `docs/direct-phone.md`, `docs/direct-phone-ideas.md`, `docs/reviews/2026-10-30-device-validation.md`

- [ ] **Step 1: Update docs**

README: phone bullet gains browse/cast and the catalog proxy. `direct-phone.md`: describe Browse, the two cast actions, progress behavior, provider-mode limitation, and the token handover (memory-only, app-mode only). `direct-phone-ideas.md`: mark Browse/cast implemented with noted limitations. Validation record: counts and the installed build.

- [ ] **Step 2: Full verification**

Run sequentially: `npm run check:types && npm run lint && npm run check:format && npm test && npm run test:direct && npm run test:native`
Expected: all pass, with the known pre-existing browser-suite failures reported separately.

- [ ] **Step 3: Build, sign and install**

Run: `npm run build:direct`; sign with the `bigscreen` profile; install over `org.cinesphere.direct`; launch; verify `/tv/status` health and that the TV serves the React phone page.

- [ ] **Step 4: Report**

Summarize the new endpoints, the cast command, the token handover decision, the provider-mode limitation, and the verification counts.
