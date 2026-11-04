# Phone now-playing card and Next episode — design

> **Implementation note (2026-11-04):** this feature shipped in protocol v5. The
> host populates the phone card through the app's `/tv/state` report; the unused
> `SetNowPlaying` and `ClearProviderContext` methods named below were removed in
> `376e4c9`. The rest of this file is the original design record.

2026-11-02. CineSphere Direct phone companion. Status: implemented.

## Intent

The phone currently shows only a bare screen title and a time readout. The user
wants to see what is playing — poster, title, season/episode — and start the
next episode without reaching for the TV remote.

**VidSrc is the primary player** (user, restated 2026-11-02; roughly 99% of
playback). The feature must work while a VidSrc provider page is open. The
native player gets the same card and Next so the phone is consistent, but
provider playback is the acceptance case.

## What exists today

- The phone polls `/api/state`, which returns `mode`, a plain `title` string,
  `fields`, `playback { playing, time, duration, muted }` and a one-shot
  `notice`. Protocol version 4.
- The TV app reports `/tv/state` (DOM-scraped title, fields, playback) every
  450 ms while it is the loaded document.
- Opening a provider replaces the app document with the provider page. The
  native host then knows only the provider `title` and the top-level video
  state; the app, its catalog data, its progress and its next-episode logic are
  not running.
- Before opening a provider, the app stores `{ media, season }` in app-origin
  `sessionStorage`. Native Back reloads `AppUrl?playerReturn=1`; boot consumes
  that record and opens the title's details for the stored season.
- The native player already computes `nextPlayback` (next episode **with a
  saved source**) and has an `onNext` action. The app can compute the next
  episode number for a provider from `media.seasons` without a network call,
  because VidSrc URLs are deterministic from title/season/episode.
- VidSrc URLs are `https://vidsrc.buzz/embed/tv/<id>/<season>/<episode>`.
  `CursorPolicy.Allowed` already restricts provider URLs.

## Goals

- During VidSrc playback the phone shows poster, title, season/episode, episode
  title and playback progress, plus **Next episode** when another episode
  exists.
- Next advances through a series repeatedly, including across a season
  boundary, and works mid-episode.
- The native player shows the same card and Next (Next uses the existing
  source-aware next playback).
- Metadata is display-only. The TMDB token, field values and session token are
  not exposed or added to any URL.
- No new polling: the existing state channel carries the data.

## Non-goals

- Auto-next or a countdown on the phone. The provider and native player keep
  their own end-of-episode behaviour.
- Provider progress tracking or resume. The provider card's progress is the
  live video position only.
- A Cinezo external-player card (no app access while it runs).
- Video preview, queue, multi-phone, TLS.
- Showing the card in Browse or on non-player screens.

## Anti-goals

- A second WebView or a background app instance just to keep metadata alive.
- Restarting playback in a different provider than the one the viewer was
  using.
- Sending secrets, field values or arbitrary URLs through the phone state.
- Making Next depend on a chain of provider URLs computed by the host; the app
  remains the authority for what plays next.

## Decisions (mine)

- The provider context is published by the app over the existing rooted
  JavaScript message channel **before** the provider navigates, and the host
  keeps it for the duration of provider mode.
- `next` is a protocol **version 5** command. It is accepted in app mode (the
  app runs the native next playback) and provider mode (the host orchestrates a
  return to the app). It carries no fields.
- In provider mode, Next **briefly returns to the app**: the host loads
  `AppUrl?playerReturn=1&next=tv:<id>:<season>:<episode>`, the app resolves the
  episode from the catalog and starts it in VidSrc, which reopens the provider.
  This brief app screen is accepted. A host-only direct jump to the next
  provider URL would work once but cannot chain without the app, so it is not
  used.
- The app computes the next provider episode from `media.seasons` (season
  episode count, then the next season's first episode). Unknown or missing
  season data means no Next.
- Native playback keeps `nextPlayback` (source-aware) as the authority for
  `hasNext`; the provider path uses the `media.seasons` rule.
- The phone shows a card, not a replacement for the existing `ON YOUR TV`
  title block; the DOM contract and `#title` stay.
- The poster must be an `https://image.tmdb.org/t/p/...` URL; otherwise it is
  omitted. The app builds it with the existing `image()` helper.
- The host emits a one-shot notice, "Starting next episode…", when it accepts a
  provider Next, so the phone explains the mode change.

## Data model

Phone-visible (`/api/state` gains `nowPlaying`):

```ts
type NowPlaying = {
  title: string; // 1..160
  poster: string | null; // https://image.tmdb.org/t/p/... , <= 2048 chars
  type: "movie" | "tv";
  season?: number; // tv only, 1..1000
  episode?: number; // tv only, 1..1000
  episodeTitle?: string; // tv only, <= 160
  hasNext: boolean;
};
```

Host-only provider context (not returned to the phone; it also carries the next
target used to build the return URL):

```ts
type ProviderContext = {
  launchId: string; // 1..100, [A-Za-z0-9_-], matches /tv/provider
  nowPlaying: NowPlaying;
  titleType: "movie" | "tv";
  titleId: number; // 1..1e9
  next: { season: number; episode: number } | null; // tv only
};
```

The app sends this as a native message before launching VidSrc:

```json
{
  "kind": "provider-context",
  "launchId": "launch-…",
  "nowPlaying": { "title": "…", "poster": "https://…", "type": "tv", "season": 2, "episode": 5, "episodeTitle": "…", "hasNext": true },
  "titleType": "tv",
  "titleId": 123,
  "next": { "season": 2, "episode": 6 }
}
```

`launchId` ties the context to the exact `/tv/provider` request. The app creates
one launch id, posts the context with it, and passes the same id to the launch
request; the host activates the context only when that launch actually opens.
A context for a failed, cancelled or superseded launch never applies to a later
provider, and Cinezo (which posts no context) gets no card.

The same `nowPlaying` shape is accepted in the app's `/tv/state` body for
native playback. `/api/state` in `mode: "provider"` returns the stored provider
context's `nowPlaying`; in `mode: "app"` it returns the app-reported one;
otherwise `null`.

## Flows

### Provider launch

1. The app's `DirectCursorPlayer` creates a launch id, computes
   `nextEpisodeOf(media, episode)` from `media.seasons`, and posts
   `provider-context` with that id through `postNativeMessage` immediately
   before calling `launchCursorPlayer(url, { launchId })` (the launcher gains
   an optional caller-supplied id instead of always generating one).
2. `HostController.ReportMessage` accepts it only when the posting document is
   the app, using a new `IsAppDocument(url)` predicate: same scheme, host, port
   and `/app/index.html` path as `AppUrl`, query and fragment ignored. This
   covers `AppUrl`, `ReturnUrl` and the `next` return URL, and replaces the
   exact-URL comparison in the catalog-token/progress gate too.
3. The host stores the context keyed by `launchId` in `RemoteSession`. When
   `OpenProvider` dequeues the matching launch, it activates the context and
   discards the pending slot; a mismatched launch gets no context. Cancelling a
   launch clears its pending context.
4. The provider opens; the phone sees `nowPlaying` and, when a next target
   exists, Next.

### Provider Next

1. The phone sends `{ "type": "next" }`.
2. Validation accepts `next` in provider mode. `RouteApi` requires a stored
   context with a next target; otherwise it returns `409 {"error":"no-next"}`.
3. The session records a pending next target and a one-shot notice, and returns
   accepted. The command is not queued.
4. `HostController.Run` dequeues the pending next target and calls
   `ReturnToApp(AppUrl + "?playerReturn=1&next=" + escaped target)`. The URL is
   built from the validated type/id/season/episode only.
5. `ReturnToApp` clears the provider context through `SetAppMode`.
6. The app boots, consumes the one-shot `next` marker, fetches the title details
   and season, finds the episode, and calls
   `controller.requestPlay(target, "vidsrc")`. `DirectCursorPlayer` then posts a
   fresh `provider-context` and reopens VidSrc. The phone card updates to the new
   episode and Next is available again.
7. If resolution fails (episode missing, catalog offline), the app shows the
   existing one-shot phone notice and opens the title's details for that season.

### Native Next

1. The app publishes `nowPlaying` (with `hasNext: Boolean(nextPlayback)`) in
   `/tv/state` while the native player is mounted.
2. The phone's Next sends `next`; in app mode the host queues it for the app.
3. `applyRemoteCommand` calls a new `onNext` handler; the app reuses its current
   `nextPlayback` action (`controller.startNext`).
4. The app's next playback mounts and republishes `nowPlaying`.

### App boot marker

`consumePlayerDetails` also parses and removes a `next` query parameter,
validated as `^tv:[1-9]\d*:[1-9]\d*:[1-9]\d*$`. It is consumed exactly once
(alongside the existing return record, which is already one-shot) and never
persisted. The next marker is returned even if the stored return record is
missing, because it carries the title id itself. The app starts the target only
when boot is ready and the catalog is live; otherwise it shows the existing
notice and falls back to details.

## Host changes

- `HostPorts`: `HostNowPlaying` and `HostProviderContext` records;
  `IHostRemote.SetNowPlaying`, `SetProviderContext`, `ActivateProviderContext`,
  `ClearProviderContext`, `SetNotice`, `TryDequeueNext(out ProviderNextTarget)`.
- `RemoteProtocol.Version = 5`; `ValidateCommand` accepts `next` with no
  payload in both modes and drops any extra client fields.
- `RemoteSession` stores the app `nowPlaying` (from `/tv/state`) and the
  provider context, split into a pending slot keyed by launch id and the active
  context. `/api/state` chooses by mode; `/tv/status` is unchanged (the app's
  controller and its `sameStatus` do not consume now-playing). `SetAppMode`
  clears the active context; `SetActive(false)` clears both and the app value.
  A pending next target is cleared on mode changes and revocation. The notice
  is one-shot, as today.
- `UpdateAppState` parses `nowPlaying` with the same bounds as the provider
  context; malformed or out-of-range values are rejected as `400` (the app is
  trusted, but the payload is validated like every other state field).
- `HostController` gains `IsAppDocument(url)` and uses it for the handover
  messages (`catalog-token`, `progress`, `provider-context`) and the obsolete
  page check. `ReportMessage` handles `provider-context`.
- `HostController.OpenProvider` receives the launch id, records it as active
  and activates the pending context only when the ids match; the pending slot is
  cleared afterwards. A context that arrives late for the already-active launch
  is activated immediately, so the bridge/HTTP ordering is not required for
  correctness. `CancelLaunch` clears the pending context for that launch.
- `HostController.Run` handles the pending next before provider launches or
  native commands; `ReturnToApp` gains an optional target URL.

## App changes

- `src/lib/nextEpisode.ts` (new, pure): `nextEpisodeOf(media, episode)` — same
  season while `number < season.episodes`, else the next season's first
  episode, else `null`. Movies return `null`.
- `DirectCursorPlayer` creates the launch id, publishes the provider context
  with it, and passes it to `launchCursorPlayer`; `cursorPlayer.ts` accepts an
  optional caller-supplied id.
- `src/features/phone/nowPlaying.ts` (new): a module-level current-now-playing
  value for the DOM-scrape based `remoteState()`, set from an App effect while
  native playback is active and cleared otherwise.
- `App`: resolves a boot `next` marker after preferences and catalog are ready,
  using the same resolve-and-play path as cast; publishes native `nowPlaying`
  and passes an `onNext` to the remote command channel.
- `useRemoteCommandChannel`/`applyRemoteCommand`: optional `onNext`.
- `playerReturn.ts`: return and consume the validated `next` marker once.

## Phone changes

- `DirectStatus` gains `nowPlaying`.
- `NowPlaying.tsx` above the video controls: poster, title, `S·E` with episode
  title, a thin progress bar from the existing seek values, and a Next button
  (`data-command="next"`) only when `hasNext` and connected. Hidden when
  `nowPlaying` is null. Movie shows no season line or Next.
- `useRemote` exposes `nowPlaying` and a `next()` action; the existing notice
  channel reports the host's "Starting next episode…".
- Styles for the card in `phone.css`.

## Validation and limits

- `title`, `episodeTitle`: <= 160 characters, non-empty title.
- `poster`: absolute `https` URL, <= 2048 chars, host exactly
  `image.tmdb.org`, path starting `/t/p/`; otherwise the whole now-playing
  value is rejected (the app always sends a valid one or null).
- `type`: `movie` or `tv`. For `tv`, season and episode are required in
  1..1000; for `movie` they are absent. `hasNext` must be a boolean.
- Provider context: `titleId` 1..1e9; `next` only for `tv`, season/episode
  1..1000; the next target must be later than the current episode (same season
  and a higher number, or a later season).
- The message gate is `IsAppDocument(documentUrl)`, not `ProviderMode` alone,
  because the provider-to-app transition can still post from the old document.
  The predicate compares scheme, host, port and the `/app/index.html` path and
  ignores the query, so `AppUrl`, `ReturnUrl` and the `next` return URL all
  qualify while provider documents do not.
- The provider context applies only to the launch id it was published for; a
  mismatched, cancelled or superseded launch never activates it.

## Testing

Native integration (`native/direct-tests`):

- Protocol v5 accepts `next` in app and provider modes and zeroes any extra
  fields.
- `/tv/state` now-playing bounds (title, poster host, season/episode, type) and
  clearing on `SetActive(false)`.
- `IsAppDocument` accepts `AppUrl`, `ReturnUrl` and
  `AppUrl?playerReturn=1&next=…`, and rejects provider and other-origin URLs.
- `provider-context` is ignored from a provider document and accepted from the
  app document; `/api/state` returns it in provider mode only.
- The context activates only for the matching launch id; a cancelled or
  mismatched launch leaves provider mode without a card.
- Provider Next: without context -> 409; with a next target -> accepted, one
  pending target, notice set, `ReturnToApp` receives the escaped
  `playerReturn=1&next=tv:…` URL, and the context is cleared.
- App-mode Next is queued for the app rather than handled natively.
- Native host cases: fake surface shows the return load after the next target
  is dequeued, and no load occurs without it.

Unit:

- `nextEpisodeOf`: same season, next season, last episode, no season data,
  movie, malformed episode.
- `providerContext` payload builder (poster URL, hasNext, next target, launch
  id sharing) and `next` marker parsing/validation.

Direct/browser:

- Phone with mocked state shows the card and poster, hides it without
  `nowPlaying`, sends `next` only when `hasNext`, and shows no Next for movies.
- Real-host native playback: card appears, Next advances to the next episode.
- Real-host provider session: opening VidSrc publishes the context, the phone
  shows the card, Next returns to the app with the marker, and the app starts
  the next episode in VidSrc.
- App boot with `?playerReturn=1&next=…` starts the episode and removes the
  marker; a malformed marker is ignored.

Docs: README, `docs/direct-phone.md`, and the ideas backlog status.

## Device checks

- Poster loads on the phone from TMDB over the internet.
- The app flash during provider Next is brief and the next VidSrc page opens
  automatically.
- Next across a season boundary.
- Next with no following episode (button hidden, no control sent).

## Risks and mitigations

- **Provider context lost or stale:** the message is posted synchronously in
  the same effect before `launchCursorPlayer` and bound to that launch id;
  without a matching context the phone shows no card and no Next, rather than
  data from an earlier launch.
- **App boot not ready:** the next start effect waits for boot readiness and a
  live catalog, then falls back to details with a notice.
- **Double Next:** after the first, the context is cleared and mode leaves
  provider; repeat presses get 409 or the button disappears.
- **Stale season data:** `media.seasons` can be absent on a restored stub; in
  that case `hasNext` is false until details are refetched. Provider launches
  from details or cast always carry fetched details.
- **App flash:** accepted; a direct host jump cannot chain episodes.
- **Metadata privacy:** only display fields, validated and never journaled;
  field values and tokens are unchanged.
