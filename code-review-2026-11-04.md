# Code review — big screen

- **Date:** 2026-11-04
- **Branch:** `main` @ `4fba3aa`
- **Scope:** whole project
- **Status:** 7 findings, all confirmed against the working tree
- **Code changes made:** none

Findings are ordered most-severe first.

---

## 1. Cast is fire-and-forget; queued commands hit the old screen

- **File:** `src/features/phone/controller.ts:228`
- **Category:** correctness
- **Verdict:** confirmed

**Summary:** Cast is dispatched fire-and-forget, so the remote loop reports state and applies queued commands before the async cast navigation/playback completes.

**Failure scenario:** A phone sends `cast` (`handleCast` awaits a details fetch and a season fetch) and quickly sends `pause` or another key. `applyRemoteCommand` invokes the async cast callback without awaiting it, so `dispatchRemote`'s commit and the `/tv/state` report finish immediately and the next command is applied to the still-mounted old screen/video instead of the cast target.

---

## 2. A failed details fetch permanently consumes the one-shot Next target

- **File:** `src/App.tsx:248`
- **Category:** correctness
- **Verdict:** confirmed

**Summary:** `startedNext` is set before the fetch, so a failure leaves the TV with no error and the phone's accepted Next silently does nothing. There is no retry.

**Failure scenario:** Phone presses Next; the host reloads with `playerReturn=1&next=tv:...`. If `detailsQuery` rejects (transient catalog/network error), `media` stays undefined, the catch only calls `setPhoneNotice`, and `startedNext.current` is already true. The effect never retries and the TV remains on the restored route (or Home) with no visible failure reason.

---

## 3. A failed season scan is treated as "no next episode"

- **File:** `src/features/catalog/useSeriesContinuation.ts:60`
- **Category:** correctness
- **Verdict:** confirmed

**Summary:** `busy` clears on error, no error is surfaced, and Details disables Play with "No next episode available" instead of retrying or reporting the failure.

**Failure scenario:** Latest progress is in season 2 while the user has season 1 selected in Details. The season-2 continuation query fails, so `advance` is false (it requires `result.isSuccess`) and `busy` becomes false while `episode` is undefined. `episodeError` only covers the selected season, so no error is shown and the primary Play button stays permanently disabled for the screen.

---

## 4. Native Next resolves the next season differently from the provider path

- **File:** `src/features/playback/useNextPlayback.ts:37`
- **Category:** correctness
- **Verdict:** confirmed

**Summary:** The native path uses an exact `season + 1` lookup and takes the raw first element instead of reusing `nextSeasonNumber` / `airedNextEpisode`, so it loses cross-season Next in cases the provider path handles.

**Failure scenario:** When `media.seasons` contains an announced season with zero episodes, a non-contiguous season number between the current and next populated season, or the season endpoint returns an empty/unsorted list, `find(s => s.number === episode.season + 1)` yields nothing or `[0]` is undefined. The native player silently loses its cross-season Next even though `nextSeasonNumber` (filters `episodes > 0`, sorts) would find the next season.

---

## 5. Cinezo launches block on an unused next-season fetch

- **File:** `src/features/playback/DirectCursorPlayer.tsx:59`
- **Category:** efficiency
- **Verdict:** confirmed

**Summary:** The cross-season lookup runs before every provider launch, but only VidSrc consumes it, so Cinezo launches wait on an unnecessary TMDB season request.

**Failure scenario:** Opening a Cinezo episode that is the last of its season runs `queryClient.fetchQuery(seasonQuery(...))` (raced against the timeout) and awaits it before `launchCursorPlayer`. With a slow or offline catalog, Cinezo opens late, and the fetched data is discarded because `providerContextMessage` is only posted when the URL host is `vidsrc.buzz`.

---

## 6. Dialog title loses to the page heading on the phone card

- **File:** `src/features/phone/controller.ts:314`
- **Category:** correctness
- **Verdict:** confirmed

**Summary:** `querySelector` returns the first match in document order, not selector-list priority, so an open dialog's title loses to the route heading.

**Failure scenario:** With `PlaybackSetup` or `PhonePairingDialog` open, the dialog's `role=dialog h2` renders after the route's `main h1` in the DOM. The phone's "ON YOUR TV" title keeps showing the page title instead of "Set up playback" / "Phone remote". The dialog selector only wins when the dialog happens to precede `main h1` in tree order.

---

## 7. Unused `SetNowPlaying` / `ClearProviderContext` API surface

- **File:** `native/CineSphere.Direct/Host/HostPorts.cs:47`
- **Category:** simplification
- **Verdict:** confirmed

**Summary:** `IHostRemote.SetNowPlaying` and `ClearProviderContext` are declared and forwarded but never called by `HostController`; the phone card is actually populated by `UpdateAppState` parsing `/tv/state`.

**Failure scenario:** No runtime failure today, but the API is misleading dead surface: `RemoteSession.SetNowPlaying` writes `appNowPlaying` along a second path nothing invokes, while the live source is `UpdateAppState`'s strict `nowPlaying` parse. A future caller of `SetNowPlaying` (or `ClearProviderContext`, whose teardown is already duplicated by `SetAppMode` / `SetActive` / `Revoke` / `UpdateProviderState`) can silently diverge from the real state.

---

## Suggested order of work

1. Finding 1 — await the cast callback in the dispatch path so the queue cannot overtake navigation.
2. Finding 2 — allow a retry (or surface the failure on the TV) when the one-shot Next fetch fails.
3. Finding 3 — distinguish fetch errors from "no next episode" in Details.
4. Finding 4 — reuse `nextSeasonNumber` / `airedNextEpisode` in the native path.
5. Findings 5–7 — small cleanup and correctness fixes.
