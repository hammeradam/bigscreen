# Phone Now-Playing Card and Next Episode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show what is playing on the phone with a poster, title, season/episode and progress, and let the viewer start the next episode from the phone — first during VidSrc playback, then during native playback.

**Architecture:** The app publishes display-only now-playing metadata to the native host: through `/tv/state` while the app is loaded, and through a rooted `provider-context` message before VidSrc replaces the app page. The host serves it in `/api/state` and, on a validated protocol-v5 `next` command in provider mode, returns to the app with a one-shot `playerReturn=1&next=tv:<id>:<season>:<episode>` URL so the app can resolve and relaunch the next episode in VidSrc. In app mode, `next` is queued to the app's existing native next-episode action.

**Tech Stack:** React 18 + TypeScript (Vite), .NET 6 Tizen host (`HttpListener`, NUI WebView), Vitest, Playwright (main and Direct suites), native C# integration checks.

**Spec:** `docs/superpowers/specs/2026-11-02-phone-now-playing-design.md`

## Global Constraints

- VidSrc is the primary player: provider playback is the acceptance case. Native playback gets the same card.
- Protocol version is 5; the native host and `src/platform/directProtocol.ts` must agree (the contract test enforces it).
- Metadata is display-only. Never send the TMDB token, phone/session token, field values, or arbitrary URLs to the phone.
- Bounds: title and episode title `<= 160` characters; poster `<= 2048` characters, absolute `https`, host exactly `image.tmdb.org`, path starting `/t/p/`; title id `1..1_000_000_000`; season and episode `1..1000`.
- Provider metadata is accepted only from the app document (`IsAppDocument`), never from a provider page or after `ProviderMode` starts.
- A provider context applies only to the launch id it was published with.
- No new polling loops: reuse the existing `/tv/state`, `/api/state` and `/tv/provider` channels.
- The `next` command carries no fields; extra client properties are dropped like every other command.
- Existing security and lifecycle rules stay: no token in URLs, no uninstall on install, `npm run build:tv` for the signed build.
- All work is on `main`; commit after each task.

## Review Focus

- A provider opens with no matching context (Cinezo, a cancelled launch, a superseded launch): the phone must show no now-playing card rather than another title's metadata. (Task 3)
- Next is pressed twice, or pressed while the host is already returning to the app: at most one episode starts. (Task 4)
- The app boots with a malformed or foreign `next` marker: it must open Home safely, never a broken player or a crash. (Task 6)
- A context contains a token-like extra property, a field value, or a non-TMDB poster URL: the host must reject or drop it, and the phone must never receive it. (Tasks 2, 3, 5)
- A provider document posts a forged `provider-context` or `catalog-token`: it must be ignored, including during the provider-to-app transition. (Task 3)

---

## File Map

Native host:

- `native/CineSphere.Direct/Host/HostPorts.cs` — `HostNowPlaying`, `HostProviderContext`, `ProviderNextTarget`; new `IHostRemote` methods.
- `native/CineSphere.Direct/Remote/RemoteProtocol.cs` — version 5, `next` validation, metadata parsers, poster rules.
- `native/CineSphere.Direct/Remote/RemoteSession.cs` — app/provider now-playing state, launch-id correlation, pending next, notice.
- `native/CineSphere.Direct/RemoteServer.cs` — pass-throughs for the new `IHostRemote` methods.
- `native/CineSphere.Direct/Host/HostController.cs` — `IsAppDocument`, `provider-context`, next return, `ReturnToApp(url)`.
- `native/direct-tests/ProtocolCases.cs`, `SessionCases.cs`, `HostCases.cs` — coverage and the fake `IHostRemote`.

App and phone:

- `src/platform/directProtocol.ts` — version 5, `NowPlaying`, `DirectStatus.nowPlaying`.
- `src/lib/nextEpisode.ts` (new) — next-episode rule from season counts.
- `src/features/phone/handover.ts` — `providerContextMessage`.
- `src/lib/cursorPlayer.ts` — caller-supplied launch id.
- `src/features/playback/DirectCursorPlayer.tsx` — publish the context before launching VidSrc.
- `src/lib/playerReturn.ts` — parse and consume the `next` marker.
- `src/features/phone/nowPlaying.ts` (new) — module-level native now-playing for the DOM-scrape state.
- `src/features/phone/controller.ts` — `remoteState()` now-playing; `next` dispatch.
- `src/app/useRemoteCommandChannel.ts` — optional `onNext`.
- `src/App.tsx` — publish native now-playing, boot next resolution, next handler.
- `src/phone/components/NowPlaying.tsx` (new), `src/phone/App.tsx`, `src/phone/phone.css` — the card.
- Tests: `tests/next-episode.test.ts` (new), `tests/phone-handover.test.ts`, `tests/phone-now-playing.test.ts` (new), `tests/player-return.test.ts` (new), `tests/browser/player-return.spec.ts`, `tests/browser/direct-cursor.spec.ts`, `tests/browser/playback-regressions.spec.ts`, `tests/direct/phone.spec.ts`.
- Docs: `README.md`, `docs/direct-phone.md`, `docs/direct-phone-ideas.md`, `docs/reviews/2026-10-30-device-validation.md`.

---

### Task 1: Protocol version 5 and the shared now-playing type

**Files:**
- Modify: `native/CineSphere.Direct/Remote/RemoteProtocol.cs`
- Modify: `src/platform/directProtocol.ts`
- Modify: `native/direct-tests/ProtocolCases.cs`
- Modify: `tests/direct/phone.spec.ts`, `tests/phone-state.test.ts`, `tests/phone-commands.test.ts` (fixture protocol number only)

**Interfaces:**
- Produces: `RemoteProtocol.Version == 5`; app-mode `next` accepted by `ValidateCommand`.
- Produces: `NowPlaying` and `DirectStatus.nowPlaying`, used by every later task.

- [ ] **Step 1: Update the failing expectations and add the next-command test**

In `native/direct-tests/ProtocolCases.cs`, change every `protocolVersion == 4` assertion to `== 5` and add after the existing valid app command:

```csharp
var next = await Json(await Send("/api/command", new { type = "next", hostRevision = 5 }, token));
check(next.GetProperty("accepted").GetBoolean(), "an app-mode next command is accepted");
var nextCommands = await Json(await Send("/tv/commands", tv: true));
check(nextCommands.GetProperty("commands").EnumerateArray()
    .Any(c => c.GetProperty("type").GetString() == "next"), "next is delivered to the app");
```

Also send `{ type = "next", key = "Enter", hostRevision = 5 }` and assert the delivered command's `key` property serializes as JSON null (`GetProperty("key").ValueKind == JsonValueKind.Null`).

- [ ] **Step 2: Run the native checks and watch them fail**

Run: `.local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj`
Expected: FAIL on `status advertises protocol version five`.

- [ ] **Step 3: Implement the protocol bump**

In `RemoteProtocol.cs`: `public const int Version = 5;`. In `ValidateCommand`, add `bool next = command.Type == "next";` and include `next` in the app-mode branch only (provider acceptance comes in Task 4). The existing field scrub already clears `Key`, `Text`, `FieldId`, `Position`, and cast fields for non-matching types.

In `src/platform/directProtocol.ts`: `directProtocolVersion = 5` and add:

```ts
export type NowPlaying = {
  title: string;
  poster: string | null;
  type: "movie" | "tv";
  season?: number | null;
  episode?: number | null;
  episodeTitle?: string | null;
  hasNext: boolean;
};
```

Add `nowPlaying?: NowPlaying | null;` to `DirectStatus`. Update the `protocolVersion: 4` fixture literals in `tests/direct/phone.spec.ts` and `tests/phone-state.test.ts` to 5 (`tests/phone-commands.test.ts` uses a cast, so only change it if it asserts the number).

- [ ] **Step 4: Run the native and unit checks**

Run: `.local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj`
Expected: PASS, including `an app-mode next command is accepted`.
Run: `npx vitest run tests/protocol-contract.test.ts tests/phone-state.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add native/CineSphere.Direct/Remote/RemoteProtocol.cs native/direct-tests/ProtocolCases.cs src/platform/directProtocol.ts tests/direct/phone.spec.ts tests/phone-state.test.ts
git commit -m "feat(direct): protocol v5 adds the next command and now-playing type"
```

---

### Task 2: App-reported now-playing through `/tv/state` and `/api/state`

**Files:**
- Modify: `native/CineSphere.Direct/Host/HostPorts.cs`
- Modify: `native/CineSphere.Direct/Remote/RemoteProtocol.cs`
- Modify: `native/CineSphere.Direct/Remote/RemoteSession.cs`
- Modify: `native/CineSphere.Direct/RemoteServer.cs`
- Modify: `native/direct-tests/SessionCases.cs`
- Modify: `native/direct-tests/HostCases.cs` (fake `IHostRemote`)

**Interfaces:**
- Produces: `HostNowPlaying(string Title, string? Poster, string Type, int? Season, int? Episode, string? EpisodeTitle, bool HasNext)`.
- Produces: `IHostRemote.SetNowPlaying(HostNowPlaying? value)`; `RemoteServer.SetNowPlaying` delegates to the session.
- Produces: `RemoteProtocol.TryNowPlaying(JsonElement element, out HostNowPlaying value)` and `RemoteProtocol.ValidPoster(string value)`.
- Consumes: the `NowPlaying` shape from Task 1.

- [ ] **Step 1: Write the failing session tests**

Add a `NowPlaying` case to `native/direct-tests/SessionCases.cs` and call it from `Run`:

```csharp
var token = await fixture.Pair(check);
await fixture.Send("/tv/state", new
{
    title = "Home",
    fields = Array.Empty<object>(),
    nowPlaying = new
    {
        title = "Dune: Part Two",
        poster = "https://image.tmdb.org/t/p/w342/poster.jpg",
        type = "movie",
        season = (int?)null,
        episode = (int?)null,
        episodeTitle = (string?)null,
        hasNext = false
    }
}, tv: true);
var state = await fixture.Json(await fixture.Send("/api/state", token: token), check);
check(state.GetProperty("nowPlaying").GetProperty("title").GetString() == "Dune: Part Two", "app now-playing reaches the phone");
check(!state.GetProperty("nowPlaying").GetProperty("hasNext").GetBoolean(), "a movie has no next episode");

var rejected = await fixture.Send("/tv/state", new { title = "Home", fields = Array.Empty<object>(), nowPlaying = new { title = "Bad", poster = "http://evil.test/x.jpg", type = "movie", hasNext = false } }, tv: true);
check(rejected.StatusCode == HttpStatusCode.BadRequest, "a non-TMDB poster is rejected");
var after = await fixture.Json(await fixture.Send("/api/state", token: token), check);
check(after.GetProperty("nowPlaying").GetProperty("title").GetString() == "Dune: Part Two", "a rejected report does not replace the last valid card");
```

Also assert `400` for a 161-character title, a `tv` value missing `episode`, and a `movie` value carrying a season. Then call `fixture.Server.SetActive(false)`; re-activate with `SetActive(true)` (after a pause the session is still paired) and assert `/api/state` returns `nowPlaying` as JSON null.

- [ ] **Step 2: Run and watch them fail**

Run: `.local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj`
Expected: FAIL — `nowPlaying` missing / `SetNowPlaying` does not exist.

- [ ] **Step 3: Implement the state**

In `HostPorts.cs` add the record and `void SetNowPlaying(HostNowPlaying? value);` to `IHostRemote`. In `RemoteProtocol.cs` add:

```csharp
public static bool TryNowPlaying(JsonElement element, out HostNowPlaying value)
public static bool ValidPoster(string value) =>
    value.Length <= 2048 && Uri.TryCreate(value, UriKind.Absolute, out var uri)
    && uri.Scheme == Uri.UriSchemeHttps && uri.Host == "image.tmdb.org"
    && uri.AbsolutePath.StartsWith("/t/p/", StringComparison.Ordinal);
```

`TryNowPlaying` validates the design bounds, requires non-null `season`/`episode` for `tv`, requires those fields to be null or absent for `movie`, and requires `hasNext` to be a boolean.

In `RemoteSession.cs`: a private `HostNowPlaying? appNowPlaying`; `SetNowPlaying` stores it. In `UpdateAppState`, set `appNowPlaying = null`, then if the body has a non-null `nowPlaying` call `TryNowPlaying` and throw `RemoteRequestError(400)` on failure. Add `nowPlaying` to the `/api/state` payload (`mode == "provider" ? activeProviderNowPlaying : appNowPlaying`; provider comes in Task 3, so use `appNowPlaying` now). Clear it in `SetActive(false)`, `SetAppMode()`, and `Dispose`.

In `RemoteServer.cs` add `public void SetNowPlaying(HostNowPlaying? value) => session.SetNowPlaying(value);`. In `HostCases.cs` the fake `Remote` implements it as `public HostNowPlaying? NowPlaying; public void SetNowPlaying(HostNowPlaying? value) => NowPlaying = value;`.

- [ ] **Step 4: Run the native checks**

Run: `.local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add native/CineSphere.Direct/Host/HostPorts.cs native/CineSphere.Direct/Remote/RemoteProtocol.cs native/CineSphere.Direct/Remote/RemoteSession.cs native/CineSphere.Direct/RemoteServer.cs native/direct-tests/SessionCases.cs native/direct-tests/HostCases.cs
git commit -m "feat(direct): host carries app now-playing state to the phone"
```

---

### Task 3: Provider context, app-document gate and launch correlation

**Files:**
- Modify: `native/CineSphere.Direct/Host/HostPorts.cs`
- Modify: `native/CineSphere.Direct/Remote/RemoteProtocol.cs`
- Modify: `native/CineSphere.Direct/Remote/RemoteSession.cs`
- Modify: `native/CineSphere.Direct/RemoteServer.cs`
- Modify: `native/CineSphere.Direct/Host/HostController.cs`
- Modify: `native/direct-tests/HostCases.cs`, `native/direct-tests/SessionCases.cs`

**Interfaces:**
- Produces: `HostProviderContext(string LaunchId, HostNowPlaying NowPlaying, string TitleType, long TitleId, int? NextSeason, int? NextEpisode)`.
- Produces: `IHostRemote.SetProviderContext(HostProviderContext value)`, `ActivateProviderContext(string launchId)`, `ClearProviderContext()`.
- Produces: `RemoteProtocol.TryProviderContext(JsonElement element, out HostProviderContext value)`.
- Produces: `HostController.IsAppDocument(string? url)`, `HostController.OpenProvider(string url, string? launchId = null)`.
- Consumes: Task 2's `HostNowPlaying` and `TryNowPlaying`.

- [ ] **Step 1: Write the failing host tests**

In `HostCases.cs` add to the first fixture after `PageLoaded(HostController.AppUrl)`:

```csharp
var context = "{\"kind\":\"provider-context\",\"launchId\":\"launch-1\",\"nowPlaying\":{\"title\":\"The Last of Us\",\"poster\":\"https://image.tmdb.org/t/p/w342/p.jpg\",\"type\":\"tv\",\"season\":2,\"episode\":5,\"episodeTitle\":\"When We Are in Need\",\"hasNext\":true},\"titleType\":\"tv\",\"titleId\":100088,\"next\":{\"season\":2,\"episode\":6}}";
f.Host.ReportMessage(context);
check(f.Remote.Contexts.Count == 1 && f.Remote.Contexts[0].LaunchId == "launch-1", "the app can publish a provider context");
f.Log.Clear();
f.Host.OpenProvider("https://vidsrc.buzz/embed/tv/100088/2/5", "launch-1");
check(f.Remote.Activations.SequenceEqual(new[] { "launch-1" }), "the launched provider activates its matching context");
f.Host.OpenProvider("https://www.cinezo.st/watch/tv/100088", "launch-2");
check(f.Remote.Activations.Last() == "launch-2", "a provider without a matching context activates nothing");
```

After the existing provider-page gate assertions add:

```csharp
f.Host.ReportMessage(context);
check(f.Remote.Contexts.Count == 1, "a provider document cannot publish a provider context");
```

Add a third fixture: `PageLoaded(HostController.AppUrl + "?playerReturn=1&next=tv%3A100088%3A2%3A6")`, then `ReportMessage` a catalog token and assert it is accepted ("the next return document is still the app").

In `SessionCases.cs`:

```csharp
var nowPlaying = new HostNowPlaying("The Last of Us", "https://image.tmdb.org/t/p/w342/p.jpg", "tv", 2, 5, "When We Are in Need", true);
server.SetProviderContext(new HostProviderContext("launch-1", nowPlaying, "tv", 5, 2, 6));
server.ActivateProviderContext("launch-1");
server.UpdateProviderState("VidSrc player");
var providerState = await fixture.Json(await fixture.Send("/api/state", token: token), check);
check(providerState.GetProperty("nowPlaying").GetProperty("title").GetString() == "…", "provider mode exposes the launch context");
server.SetAppMode();
var appState = await fixture.Json(await fixture.Send("/api/state", token: token), check);
check(appState.GetProperty("nowPlaying").ValueKind == JsonValueKind.Null, "returning to the app clears the provider card");
```

Add a late-context case: `UpdateProviderState` → `ActivateProviderContext("launch-1")` → `SetProviderContext(...launch-1...)` → `/api/state` returns it. Add a cancelled-launch case: `SetProviderContext(...)`, POST `/tv/provider/cancel` with that id, `ActivateProviderContext(id)`, then `/api/state` in provider mode returns null.

- [ ] **Step 2: Run and watch them fail**

Run: `.local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj`
Expected: FAIL — `SetProviderContext`/`IsAppDocument` do not exist.

- [ ] **Step 3: Implement context storage and the gate**

`HostPorts.cs`: add the record and the three methods. `RemoteProtocol.TryProviderContext` validates the launch id with `ValidLaunchId`, the nested `nowPlaying`, `titleType`, `titleId`, the optional `next` (tv only, later than the current episode by season or by number), and requires `nowPlaying.HasNext == (next != null)`.

`RemoteSession` keeps `HostProviderContext? pendingContext, activeContext` and `string activeLaunchId`. `SetProviderContext` stores pending and, when `mode == "provider"` and the id equals `activeLaunchId`, activates it immediately. `ActivateProviderContext(id)` sets `activeLaunchId`, moves a matching pending context to active, and otherwise clears active. `ClearProviderContext()` clears all three. `CancelLaunch` clears a pending context for that launch id. `SetAppMode`, `SetActive(false)`, and `Dispose` clear the context and the app now-playing. `/api/state` uses the active provider context in provider mode.

`HostController`:

```csharp
public static bool IsAppDocument(string? url)
```

compares a parsed URL's scheme, host, port and `AbsolutePath` with `AppUrl`'s, ignoring the query. Replace the exact-URL condition in `ReportMessage` with `if (ProviderMode || !IsAppDocument(documentUrl)) return;`. Make `ObsoletePage` use `IsAppDocument(url)`. Handle `kind == "provider-context"` in `ReportMessage` by calling `TryProviderContext` and `remote.SetProviderContext`. Change `OpenProvider(string url, string? launchId = null)` to call `remote.ActivateProviderContext(launchId ?? "")` before `UpdateProviderState`, and change `Drain` to pass `launch.LaunchId`.

`RemoteServer` delegates the three new methods. `HostCases`' fake `Remote` records `Contexts` (list) and `Activations` (list), implements `SetProviderContext`, `ActivateProviderContext`, `ClearProviderContext`.

- [ ] **Step 4: Run the native checks**

Run: `.local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add native/CineSphere.Direct/Host/HostPorts.cs native/CineSphere.Direct/Remote/RemoteProtocol.cs native/CineSphere.Direct/Remote/RemoteSession.cs native/CineSphere.Direct/RemoteServer.cs native/CineSphere.Direct/Host/HostController.cs native/direct-tests/HostCases.cs native/direct-tests/SessionCases.cs
git commit -m "feat(direct): carry provider now-playing with launch correlation"
```

---

### Task 4: Provider Next orchestration

**Files:**
- Modify: `native/CineSphere.Direct/Host/HostPorts.cs`
- Modify: `native/CineSphere.Direct/Remote/RemoteProtocol.cs`
- Modify: `native/CineSphere.Direct/Remote/RemoteSession.cs`
- Modify: `native/CineSphere.Direct/RemoteServer.cs`
- Modify: `native/CineSphere.Direct/Host/HostController.cs`
- Modify: `native/direct-tests/SessionCases.cs`, `native/direct-tests/HostCases.cs`

**Interfaces:**
- Produces: `ProviderNextTarget(string TitleType, long TitleId, int Season, int Episode)`.
- Produces: `IHostRemote.TryDequeueNext(out ProviderNextTarget target)`.
- Produces: `HostController.ReturnToApp(string? url = null)`.
- Consumes: Task 3's active provider context.

- [ ] **Step 1: Write the failing tests**

`SessionCases.cs`: set up and activate a context with next season 2/episode 6, `UpdateProviderState`, then:

```csharp
var accepted = await fixture.Json(await fixture.Send("/api/command", new { type = "next", hostRevision = fixture.Server.HostRevision }, token), check);
check(accepted.GetProperty("accepted").GetBoolean(), "provider next is accepted");
check(fixture.Server.TryDequeueNext(out var target) && target is { TitleId: 5, Season: 2, Episode: 6 }, "provider next queues the next target");
check(!fixture.Server.TryDequeueNext(out _), "a next target is delivered once");
var state = await fixture.Json(await fixture.Send("/api/state", token: token), check);
check(state.GetProperty("notice").GetString() == "Starting next episode…", "the phone sees the transition notice");
```

Add: a second `next` before the dequeue still yields one identical target; without a context the command returns `409` with `{"error":"no-next"}`; after `SetAppMode` a queued target is gone.

`HostCases.cs`: after opening a provider and `PageLoaded`, enqueue a next target in the fake remote:

```csharp
f.Remote.Nexts.Enqueue(new ProviderNextTarget("tv", 100088, 2, 6));
f.Host.Drain();
check(f.Host.State.Mode == HostMode.App, "provider next returns to the app");
check(f.Log.Last() == "load:" + HostController.AppUrl + "?playerReturn=1&next=tv%3A100088%3A2%3A6", "provider next loads the one-shot next marker");
check(f.Log.Contains("app"), "the app mode is restored before the load");
```

Provider-mode acceptance and the no-next `409` are covered in `SessionCases`; `ProtocolCases` keeps its app-mode next case from Task 1 and needs no provider change.

- [ ] **Step 2: Run and watch them fail**

Run: `.local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj`
Expected: FAIL — `TryDequeueNext` does not exist / provider next is rejected.

- [ ] **Step 3: Implement next orchestration**

`RemoteProtocol.ValidateCommand`: include `next` in the provider-mode branch too.

`RemoteSession`: add `ProviderNextTarget? nextRequested`. In `RouteApi`, after validation and before the queue insert:

```csharp
if (command.Type == "next" && mode == "provider")
{
    if (activeContext?.NextSeason is not int season || activeContext.NextEpisode is not int episode)
        throw new RemoteRequestError(409, new { error = "no-next" });
    nextRequested = new ProviderNextTarget(activeContext.TitleType, activeContext.TitleId, season, episode);
    notice = "Starting next episode…";
    command.Id = ++sequence;
    command.HostRevision = Revision();
    command.AcceptedAt = clock().ToUnixTimeMilliseconds();
    return new { id = command.Id, accepted = true, hostRevision = command.HostRevision, acceptedAt = command.AcceptedAt };
}
```

Add `TryDequeueNext` (returns the target once). Clear `nextRequested` in `SetAppMode`, `SetActive(false)`, `Revoke`, `UpdateProviderState`, and `Dispose`.

`HostController.Drain`: after the exit check and before provider launches:

```csharp
if (remote.TryDequeueNext(out var next) && ProviderMode)
{
    ReturnToApp(AppUrl + "?playerReturn=1&next=" + Uri.EscapeDataString($"{next.TitleType}:{next.TitleId}:{next.Season}:{next.Episode}"));
    return;
}
```

Change `ReturnToApp(string? url = null)` to `surface.Load(url ?? ReturnUrl)`; existing callers keep working. `RemoteServer` delegates `TryDequeueNext`; the fake `Remote` gets a `Nexts` queue and the method.

- [ ] **Step 4: Run the native checks**

Run: `.local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add native/CineSphere.Direct/Host/HostPorts.cs native/CineSphere.Direct/Remote/RemoteProtocol.cs native/CineSphere.Direct/Remote/RemoteSession.cs native/CineSphere.Direct/RemoteServer.cs native/CineSphere.Direct/Host/HostController.cs native/direct-tests/SessionCases.cs native/direct-tests/HostCases.cs
git commit -m "feat(direct): provider next returns to the app with a next marker"
```

---

### Task 5: App publishes the provider context

**Files:**
- Create: `src/lib/nextEpisode.ts`
- Create: `tests/next-episode.test.ts`
- Modify: `src/features/phone/handover.ts`, `tests/phone-handover.test.ts`
- Modify: `src/lib/cursorPlayer.ts`
- Modify: `src/features/playback/DirectCursorPlayer.tsx`
- Modify: `tests/browser/direct-cursor.spec.ts`

**Interfaces:**
- Produces: `nextEpisodeOf(media: Pick<Media, "type" | "seasons">, episode?: Pick<Episode, "season" | "number">): { season: number; episode: number } | null`.
- Produces: `providerContextMessage(launchId: string, media: Media, episode: Episode | undefined, next: { season: number; episode: number } | null): string`.
- Produces: `launchCursorPlayer(url, { signal?, launchId? })`.

- [ ] **Step 1: Write the failing unit tests**

`tests/next-episode.test.ts`:

```ts
import { expect, it } from "vitest";
import { nextEpisodeOf } from "../src/lib/nextEpisode";
const seasons = [
  { number: 1, name: "Season 1", episodes: 3 },
  { number: 2, name: "Season 2", episodes: 2 },
];
it("uses the following episode in the same season", () => {
  expect(nextEpisodeOf({ type: "tv", seasons }, { season: 1, number: 1 })).toEqual({ season: 1, episode: 2 });
});
it("crosses into the next season", () => {
  expect(nextEpisodeOf({ type: "tv", seasons }, { season: 1, number: 3 })).toEqual({ season: 2, episode: 1 });
});
it("returns null at the last episode and for movies", () => {
  expect(nextEpisodeOf({ type: "tv", seasons }, { season: 2, number: 2 })).toBeNull();
  expect(nextEpisodeOf({ type: "movie" }, { season: 1, number: 1 })).toBeNull();
});
it("returns null without season data or for an unknown season", () => {
  expect(nextEpisodeOf({ type: "tv" }, { season: 1, number: 1 })).toBeNull();
  expect(nextEpisodeOf({ type: "tv", seasons }, { season: 9, number: 1 })).toBeNull();
});
```

In `tests/phone-handover.test.ts` add:

```ts
it("builds the provider context with the next target and no secrets", () => {
  const message = providerContextMessage("launch-1", media as Media, undefined, null);
  expect(JSON.parse(message)).toEqual({
    kind: "provider-context",
    launchId: "launch-1",
    nowPlaying: { title: "Alien", poster: null, type: "movie", season: null, episode: null, episodeTitle: null, hasNext: false },
    titleType: "movie",
    titleId: 1,
    next: null,
  });
  expect(message).not.toContain("token");
});
```

Add a second case for a tv media with an episode and a next target:

```ts
const episode = { id: 2, season: 2, number: 5, title: "When We Are in Need" } as Episode;
const parsed = JSON.parse(providerContextMessage("launch-2", { ...media, type: "tv" } as Media, episode, { season: 2, episode: 6 }));
expect(parsed.nowPlaying).toMatchObject({ title: "Alien", type: "tv", season: 2, episode: 5, episodeTitle: "When We Are in Need", hasNext: true });
expect(parsed.next).toEqual({ season: 2, episode: 6 });
expect(parsed.titleId).toBe(1);
```

- [ ] **Step 2: Run and watch them fail**

Run: `npx vitest run tests/next-episode.test.ts tests/phone-handover.test.ts`
Expected: FAIL — module and export missing.

- [ ] **Step 3: Implement the helper, message and launch id**

`src/lib/nextEpisode.ts` implements the rule from the spec: find the current season in `media.seasons`; same season while `number < episodes`; else the next season entry with `episodes > 0`; else null. Return `{ season, episode }`.

`handover.ts` adds `providerContextMessage`, importing `image` from `../lib/tmdb` and building `poster: image(media.poster, "w342") ?? null`. Tv values use `season`/`episode`/`episodeTitle`; movies send nulls. `hasNext` is `Boolean(next)`. `next` is passed through or null.

`cursorPlayer.ts` changes the options type to `{ signal?: AbortSignal; launchId?: string }` and uses `const launchId = options.launchId ?? createLaunchId();`.

`DirectCursorPlayer.tsx` creates `const launchId = createLaunchId();` inside the effect, computes `const next = nextEpisodeOf(media, episode)`, posts `providerContextMessage(launchId, media, episode, next)` via `postNativeMessage` only when `new URL(url).host === "vidsrc.buzz"`, then calls `launchCursorPlayer(url, { signal, launchId })`.

- [ ] **Step 4: Add the browser assertion**

In `tests/browser/direct-cursor.spec.ts`, add a test that installs a capture before boot:

```ts
await page.addInitScript(() => {
  (window as any).__directMessages = [];
  (window as any).cinesphereDirect = {
    postMessage: (message: string) => (window as any).__directMessages.push(message),
  };
});
```

Start the vidsrc flow as the existing test does, capture the `/tv/provider` launch body, then assert the `provider-context` message's `launchId` equals the body's `launchId`, its `nowPlaying.title` is the movie title, and `next` is null for a movie. Add a tv case that asserts `hasNext` and the next season/episode. Run `npm run build && npx playwright test tests/browser/direct-cursor.spec.ts`; expected PASS.

- [ ] **Step 5: Run the unit and browser checks and commit**

Run: `npx vitest run tests/next-episode.test.ts tests/phone-handover.test.ts`
Expected: PASS.
Run: `npm run build && npx playwright test tests/browser/direct-cursor.spec.ts`
Expected: PASS.

```bash
git add src/lib/nextEpisode.ts tests/next-episode.test.ts src/features/phone/handover.ts tests/phone-handover.test.ts src/lib/cursorPlayer.ts src/features/playback/DirectCursorPlayer.tsx tests/browser/direct-cursor.spec.ts
git commit -m "feat(direct): publish provider now-playing before opening VidSrc"
```

---

### Task 6: App boot next marker, native now-playing and native Next

**Files:**
- Modify: `src/lib/playerReturn.ts`
- Create: `tests/player-return.test.ts`
- Create: `src/features/phone/nowPlaying.ts`
- Create: `tests/phone-now-playing.test.ts`
- Modify: `src/features/phone/controller.ts`
- Modify: `src/app/useRemoteCommandChannel.ts`
- Modify: `src/App.tsx`
- Modify: `tests/browser/player-return.spec.ts`, `tests/browser/playback-regressions.spec.ts`

**Interfaces:**
- Produces: `parseNextTarget(value: string | null): { id: number; season: number; episode: number } | null`.
- Produces: `consumePlayerDetails(): { media?: Media; season?: number; next?: { id: number; season: number; episode: number } } | undefined`.
- Produces: `publishNowPlaying(value: NowPlaying | null): void`, `currentNowPlaying(): NowPlaying | null`.
- Produces: `applyRemoteCommand(command, cast?, next?)` and `useRemoteCommandChannel({ ..., onNext? })`.

- [ ] **Step 1: Write the failing tests**

`tests/player-return.test.ts`:

```ts
import { expect, it } from "vitest";
import { parseNextTarget } from "../src/lib/playerReturn";
it("parses a tv next marker", () => {
  expect(parseNextTarget("tv:100088:2:6")).toEqual({ id: 100088, season: 2, episode: 6 });
});
it("rejects malformed or foreign markers", () => {
  expect(parseNextTarget(null)).toBeNull();
  expect(parseNextTarget("movie:1:1:1")).toBeNull();
  expect(parseNextTarget("tv:0:2:6")).toBeNull();
  expect(parseNextTarget("tv:100088:0:6")).toBeNull();
  expect(parseNextTarget("tv:100088:2")).toBeNull();
  expect(parseNextTarget("tv:100088:2:1001")).toBeNull();
});
```

`tests/phone-now-playing.test.ts`: publish an object, `currentNowPlaying()` returns it; publish `null`, returns null.

In `tests/browser/player-return.spec.ts` add a case navigating to `/?playerReturn=1&next=tv:100088:2:6` with TMDB details/season routes and assert `iframe` `src` contains `vidsrc.buzz/embed/tv/100088/2/6`, the URL no longer has `next`, and a malformed `next=tv:100088:0:6` opens Home.

In `tests/browser/playback-regressions.spec.ts` add a test that calls `asDirectHost(page)`, mocks `/tv/status` (`{ mode: "app", paired: true }`) and `/tv/commands` (`{ commands: [], paired: true }`), seeds a native movie source (as the first test does), starts playback, and captures `/tv/state` bodies. Assert the latest body's `nowPlaying` is `{ title: "Dune: Part Two", type: "movie", hasNext: false }` and that the body contains no `token` or field value.

- [ ] **Step 2: Run and watch them fail**

Run: `npx vitest run tests/player-return.test.ts tests/phone-now-playing.test.ts`
Expected: FAIL — exports missing.
Run: `npm run build && npx playwright test tests/browser/player-return.spec.ts`
Expected: FAIL — the next episode does not open.

- [ ] **Step 3: Implement the app wiring**

`playerReturn.ts`: export `parseNextTarget`, used by `consumePlayerDetails`. When `playerReturn=1`, read and delete `next` with `history.replaceState` alongside `playerReturn`. Return the parsed `next` even when the stored media record is missing.

`nowPlaying.ts` stores a module-level value. `controller.ts` `remoteState()` adds `nowPlaying: currentNowPlaying()`.

`applyRemoteCommand(command, cast, next)`: after the cast branch, `if (command.type === "next") { next?.(); return; }`. `useRemoteCommandChannel` accepts `onNext` and passes it.

`App.tsx`:

- Capture the one-shot return (including `next`) in one initializer so it is consumed once:

```ts
const [initial] = useState(() => {
  const previous = consumePlayerDetails();
  return {
    routes: previous?.media
      ? [{ page: "home" }, { page: "details", media: previous.media, initialSeason: previous.season }]
      : [{ page: "home" }],
    next: previous?.next,
  };
});
const [navigation] = useState(() => createNavigationStore(initial.routes, () => navigationPorts.current!));
```

- Add an effect gated on `ready && client.live && initial.next && !startedNext.current` that fetches `detailsQuery(client, { type: "tv", id } as Media)`, then `seasonQuery(client, media, season)`, finds the episode, and calls `controller.requestPlay({ media: { ...media, type: "tv" }, episode }, "vidsrc")`. On failure call `setPhoneNotice` and `navigate` to details with `initialSeason: season`.
- Add `const nextAction = useRef<() => void>(() => {})`; pass `onNext: () => nextAction.current()` to `useRemoteCommandChannel`; set `nextAction.current` in an effect to call `controller.startNext(toPlayableTarget(nextPlayback.media, nextPlayback.episode), nextPlayback.source, nextPlayback.restart)` when `nextPlayback` exists.
- Add an effect that publishes native now-playing while `playback?.provider === "native"` (title, `image(media.poster, "w342")`, type, episode fields, `hasNext: Boolean(nextPlayback)`) and publishes null otherwise/on cleanup.

- [ ] **Step 4: Run the tests**

Run: `npx vitest run tests/player-return.test.ts tests/phone-now-playing.test.ts`
Expected: PASS.
Run: `npm run build && npx playwright test tests/browser/player-return.spec.ts tests/browser/playback-regressions.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/playerReturn.ts tests/player-return.test.ts src/features/phone/nowPlaying.ts tests/phone-now-playing.test.ts src/features/phone/controller.ts src/app/useRemoteCommandChannel.ts src/App.tsx tests/browser/player-return.spec.ts tests/browser/playback-regressions.spec.ts
git commit -m "feat(direct): resolve provider next on boot and publish native now-playing"
```

---

### Task 7: Phone now-playing card and Next button

**Files:**
- Create: `src/phone/components/NowPlaying.tsx`
- Modify: `src/phone/App.tsx`, `src/phone/phone.css`
- Modify: `tests/direct/phone.spec.ts`

**Interfaces:**
- Consumes: `DirectStatus.nowPlaying` (Task 1), `actions.command({ type: "next" })`, `seekValue`, `seekMax`, `seekTime` from `useRemote`.

- [ ] **Step 1: Write the failing Direct phone tests**

Add to `tests/direct/phone.spec.ts` using `openMockPhone`:

```ts
const nowPlaying = {
  title: "The Last of Us",
  poster: "https://image.tmdb.org/t/p/w342/poster.jpg",
  type: "tv",
  season: 2,
  episode: 5,
  episodeTitle: "When We Are in Need",
  hasNext: true,
};

test("shows the now-playing card and sends next", async ({ browser }) => {
  const { phone, commands } = await openMockPhone(browser, appState({
    mode: "provider",
    title: "VidSrc player",
    nowPlaying,
    playback: { playing: true, time: 60, duration: 120, muted: false },
  }));
  await expect(phone.locator("#now-playing h3")).toHaveText("The Last of Us");
  await expect(phone.locator("#now-playing img")).toHaveAttribute("src", nowPlaying.poster);
  await expect(phone.locator("#now-playing")).toContainText("S2 · E5 · When We Are in Need");
  await phone.getByRole("button", { name: "Next episode" }).click();
  await expect.poll(() => commands).toContainEqual({ type: "next" });
});

test("hides the card without now-playing and hides next for movies", ... );
```

The second test checks `#now-playing` is hidden when `nowPlaying` is absent and that `appState({ nowPlaying: { ...nowPlaying, type: "movie", season: null, episode: null, episodeTitle: null, hasNext: false } })` renders no Next button.

- [ ] **Step 2: Run and watch them fail**

Run: `npm run build && npm run build:phone && npx playwright test --config playwright.direct.config.ts tests/direct/phone.spec.ts -g "now-playing"`
Expected: FAIL — `#now-playing` not found.

- [ ] **Step 3: Implement the card**

`NowPlaying.tsx` exports `NowPlayingCard` (named to avoid colliding with the imported `NowPlaying` type) and renders only when `nowPlaying` exists:

```tsx
<section id="now-playing">
  {nowPlaying.poster && <img src={nowPlaying.poster} alt="" loading="lazy" />}
  <div>
    <h3>{nowPlaying.title}</h3>
    {nowPlaying.type === "tv" && <p>S{nowPlaying.season} · E{nowPlaying.episode}{nowPlaying.episodeTitle ? ` · ${nowPlaying.episodeTitle}` : ""}</p>}
    {playback && <div className="now-playing-progress" role="progressbar" aria-valuemin={0} aria-valuemax={seekMax} aria-valuenow={seekValue}><span style={{ width: `${seekMax > 0 ? Math.min(100, (seekValue / seekMax) * 100) : 0}%` }} /></div>}
    {nowPlaying.hasNext && <button data-command="next" disabled={disabled} onClick={onNext}>Next episode</button>}
  </div>
</section>
```

Place `<NowPlayingCard>` above `<Playback>` in the controls section of `src/phone/App.tsx`, passing `remote.status?.nowPlaying ?? null`, playback, seek values, `!remote.connected`, and `() => void remote.actions.command({ type: "next" })`. Add styles in `phone.css` (poster 64×96, rounded, dark card, thin progress bar).

- [ ] **Step 4: Run the Direct phone tests**

Run: `npm run build && npm run build:phone && npx playwright test --config playwright.direct.config.ts tests/direct/phone.spec.ts`
Expected: PASS (all existing phone tests plus the new card tests).

- [ ] **Step 5: Commit**

```bash
git add src/phone/components/NowPlaying.tsx src/phone/App.tsx src/phone/phone.css tests/direct/phone.spec.ts
git commit -m "feat(direct): phone now-playing card and next episode control"
```

---

### Task 8: Docs, full verification and device install

**Files:**
- Modify: `README.md`, `docs/direct-phone.md`, `docs/direct-phone-ideas.md`, `docs/reviews/2026-10-30-device-validation.md`

- [ ] **Step 1: Update the docs**

`docs/direct-phone.md`: describe the card in provider and native playback, the Next behaviour (provider briefly returns to the app; native uses the saved next source), the no-next case, and that the poster loads from TMDB.
`docs/direct-phone-ideas.md`: mark "Now-playing card and Next episode" implemented 2026-11-02, including the provider-return design and its brief app screen.
`README.md`: mention the phone card in the Direct/phone section.
`docs/reviews/2026-10-30-device-validation.md`: add a dated "Phone now-playing and Next — 2026-11-02" section with the verification counts, the provider-return design, and what remains for device confirmation.

- [ ] **Step 2: Run the full check suite**

Run: `npm run check`
Expected: types, lint, format, 120+ unit tests, main browser, Direct browser and both native executables pass.

- [ ] **Step 3: Build, sign, install and check health**

Run: `npm run build:tv`
Expected: the signed package installs over the existing app on QE65S90FATXXH, launches, and prints both heartbeat ages.

- [ ] **Step 4: Commit the docs**

```bash
git add README.md docs/direct-phone.md docs/direct-phone-ideas.md docs/reviews/2026-10-30-device-validation.md
git commit -m "docs(direct): phone now-playing and provider next"
```

- [ ] **Step 5: Report**

Report the verification counts, the device install result, and the remaining device checks: the VidSrc card on the phone, Next mid-episode, Next across a season boundary, and no-next at the final episode.

---

## Self-Review

- Spec coverage: provider metadata handover (5, 3), card (7), provider Next (4, 6), native Next (6), validation/privacy (2, 3), app-boot marker (6), launch correlation (3), docs/device (8).
- Review Focus coverage: no-context provider (3), double Next (4), malformed marker (6), metadata privacy (2, 3, 5), forged provider message (3).
- Type names are consistent across tasks: `HostNowPlaying`, `HostProviderContext`, `ProviderNextTarget`, `NowPlaying`, `nextEpisodeOf`, `providerContextMessage`, `parseNextTarget`, `publishNowPlaying`.
- The plan intentionally does not build a real-WebView provider test; the orchestration is covered by native host/session tests and the app side by browser tests. Device confirmation remains in Task 8.
