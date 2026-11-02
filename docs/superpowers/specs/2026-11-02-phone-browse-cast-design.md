# Phone browse and cast: design

Design agreed 2026-11-02. The phone companion gains a Browse screen: search the
TMDB catalog, open a title, and either start it or open it on the TV. Casting
uses the TV's watch progress, so "Play" continues a show where it left off.

## Intent

The phone currently controls whatever is already on the TV. Finding something
still means using the TV's search and keyboard. The backlog names browse and
cast as the largest usability gain, and VidSrc is the provider used almost all
of the time. This feature makes the phone the place to choose what to watch.

## Goals

- Search the catalog from the phone and see poster results.
- Open a title with overview, rating, seasons and episodes.
- Two cast actions: **Play on TV** starts playback; **Open on TV** shows the
  title's details on the TV.
- Use the TV's progress: default the selected episode to the in-progress or
  next unwatched episode, and mark watched episodes on the phone.
- Keep the TV's TMDB token on the TV; the phone never receives it.

## Non-goals

- Genre/discover browsing, My List or Continue Watching rows on the phone.
- Push/SSE; the phone keeps polling.
- Casting while a provider is open (v1 shows a message instead).
- Resuming a VidSrc stream mid-episode; VidSrc starts its own player.
- Subtitle/audio-track/speed/sleep controls.
- Native-player source management on the phone.

## Anti-goals

- The token, field values or any secret reaching the phone or a URL.
- Accepting an arbitrary provider URL from the phone.
- Starting playback without an explicit cast action.
- Changing TV navigation, provider choice or playback behavior.
- Trusting phone-supplied metadata or episode data as authority.

## Constraints

- The phone page is served over unencrypted LAN HTTP at `/`.
- TMDB is reached only by the TV; the phone has no TMDB credentials.
- The app's command channel is only drained in app mode.
- Commands expire two seconds after acceptance; the app polls within ~450 ms.
- Protocol version bumps to 4 for the new cast command.
- No new runtime dependencies. Images load from TMDB's HTTPS CDN.
- Progress is local to the TV; no account or sync.

## Design

### 1. TV token handover

The app owns the TMDB token in IndexedDB. At startup, and whenever the token
or language changes, it posts one message over the existing rooted channel:

```
{ "kind": "catalog-token", "token": "<tmdb bearer>", "language": "en-US" }
```

The host keeps the token in memory only. It is never written to the journal,
never returned by `/tv/status` or `/api/state`, and never logged. The message
is routed before the focus/playback handlers so its content cannot land in the
`nativeInput` diagnostic. An empty token clears it. Malformed or oversized
messages are dropped. The message is accepted only while the host is in app
mode: a provider page loaded in the same WebView can also reach
`window.cinesphereDirect`, so provider-mode messages are ignored. The cached
catalog is keyed by language and drops when the language changes.

This is a deliberate expansion of token exposure: the same TV device now holds
it in the native process as well as the WebView. It is not sent anywhere new.

### 2. Host catalog proxy

New authenticated phone endpoints, all behind the existing session Bearer:

| Endpoint | Returns |
| --- | --- |
| `GET /api/catalog/trending` | `{ results: TitleSummary[] }` |
| `GET /api/catalog/search?q=` | `{ results: TitleSummary[] }` |
| `GET /api/catalog/title?type=movie\|tv&id=` | `TitleDetails` |
| `GET /api/catalog/season?type=&id=&season=` | `{ episodes: EpisodeSummary[] }` |

- `TitleSummary`: `{ type, id, title, year?, poster?, rating? }`.
- `TitleDetails`: summary plus `{ overview?, genres?, runtime?, seasons?: [{ number, name, episodeCount }], progress: Record<string, { watched: boolean, updatedAt: number }> }`. Season metadata only; episode lists are fetched on demand so a long show never blocks one response.
- `EpisodeSummary`: `{ season, number, title, airDate?, runtime? }`.
- `season` is a positive integer up to 1000. The app fetches the season that
  holds the default episode first and only walks forward when it is exhausted.
- `q` is trimmed, 1–80 characters. `id` is a positive integer up to 1e9.
  `type` is `movie` or `tv`.
- Responses contain display fields only: no token, no raw TMDB payloads.
- No token configured returns `409 { error: "catalog" }`. TMDB failures return
  `502 { error: "catalog-unavailable" }`. Invalid input returns 400.
- Short caches: trending and search 60 s, details 5 minutes.

The proxy is a native component with an injectable HTTP boundary so tests can
use a stub. It maps TMDB responses to the DTOs above.

### 3. Progress handover

The app publishes progress keys whenever its progress store changes and at
startup:

```
{ "kind": "progress", "entries": [
  { "key": "tv:123:2:4", "watched": true, "updatedAt": 1760000000 }
] }
```

- Key format: `movie:{id}` or `tv:{id}:{season}:{episode}`.
- At most 500 entries; the host keeps the newest by `updatedAt`.
- Keys and flags only — no titles, episodes or media metadata.
- The host merges matching keys into `TitleDetails.progress`.
- `watched` is the app's effective state (`isWatched(entry)`), not the raw
  optional flag, so an episode finished near its end counts as watched.
- Each message replaces the host's snapshot, so removed entries disappear.
- Accepted only in app mode, like the token message.
- The phone only displays these marks in v1; it never writes progress. The
  TV remains the only place watched state can be toggled.

### 4. Cast command

New command, accepted in app mode only:

```
{
  "type": "cast",
  "action": "play" | "open",
  "titleType": "movie" | "tv",
  "titleId": 123,
  "season": 2,        // tv only, required for play, optional for open
  "episode": 4        // tv only, required for play
}
```

Validation: enum action and type; `titleId` 1–1e9; `season`/`episode` 1–1000
when present; a tv `play` requires both. The host queues it like any app
command; the app consumes it and resolves everything else itself. The phone
never supplies a URL, title text or episode metadata.

Protocol version becomes 4.

### 5. App cast handling

The app registers a cast handler with the remote command channel. On a cast it
fetches the title through its existing catalog client (cached) and then:

- **open**: navigate to the details screen with `initialSeason` when given.
- **play**: build `{ media, episode }` and call the existing playback
  controller with the user's configured provider. Movies have no episode.
  For shows the app fetches the real episode through `seasonQuery` and fails
  the cast if the episode does not exist; it never synthesizes an episode from
  phone-supplied numbers. Native-player providers keep their existing
  source/setup behavior.

Cast failures after acceptance (title not found, episode missing) are reported
through a new short `notice` string in the app state. The host stores it
(bounded to 200 characters); the next `/api/state` request returns it once and
clears it, so the phone cannot miss it to a race, and the phone shows it in its
error line. Casting while the TV is in provider mode is refused by the host
(400) and the phone explains that the TV is in the player.

### 6. Phone UI

The phone gains a **Remote / Browse** switch in the header. The remote stays
mounted; polling and provider controls keep working.

Browse screen:

- Search field (debounced 300 ms, minimum 2 characters).
- "Popular now" list when the query is empty.
- Result rows with poster, title, year and type.
- Details: poster, title, year, rating, overview, genres and runtime; for
  shows a season selector, an episode list fetched for the selected season,
  watched marks, and the computed default episode.
- Two actions: **Play on TV** and **Open on TV**. Labels reflect the selected
  episode (for example "Play S2E5" or "Continue S2E4").
- Casting shows a transient confirmation and keeps the browse state.
- Provider mode disables the actions with "Return to CineSphere on the TV
  first". A missing token shows "Set up the catalog token in TV Settings".

The default episode follows the TV's existing continuation rule: find the
latest progress entry for the show; if it is not effectively watched, default
to it; otherwise start from that entry's episode and pick the first later,
unwatched, already-aired episode, walking forward through seasons. The phone
fetches the season that holds that entry first and only requests further
seasons when needed. It never starts from season 1 when later progress exists,
and it excludes future-dated episodes. The phone refetches details when the
details view opens and after a cast; the host merges live progress into cached
metadata on every request, so marks are current without freezing the cache.

### 7. Testing

- Native: catalog route auth and validation; DTO mapping against a stub TMDB;
  token and progress message handling; token never present in `/tv/status` or
  `/api/state`; cast validation and app-mode-only delivery; bounded messages.
- Unit (Vitest): phone next-episode selection; cast action bodies; browse
  client mapping; token/progress publishing message shapes; app cast handler
  resolution for movie/open and show/play.
- Direct Playwright: Browse search, results, details and cast POST bodies
  against a mocked catalog; provider-mode disable; watched marks; a real cast
  delivered through the host to the TV app for one movie and one episode.
- Existing suites stay green with protocol fixtures updated to 4.

## Risks

- TMDB fields vary; map defensively and hide what is missing.
- The app may publish a token late or not at all; catalog requests must answer
  clearly until it arrives.
- Progress drift between app and host: the app remains the authority; the host
  stores only what it is told.
- Images fail offline or under CSP: show a placeholder, never block the row.
- Cast commands can arrive while the TV is changing screens; the host's
  revision check and the app's navigation generation drop stale casts.

## Decisions made

- Host-side catalog proxy; the phone has no TMDB access.
- Token handover over the rooted channel, memory only, app mode only, with the
  app's language for cache keying.
- Progress handover replaces the host snapshot and uses the effective watched
  state; the phone is display-only for marks.
- Episode lists are fetched per season on demand; details never blocks on them.
- Cached metadata is merged with live progress on every request.
- Cast is a queued app command; the app fetches the real episode before play.
- Cast failures reach the phone through a bounded notice in the app state.
- App-mode casting only in v1.
- Protocol version 4.

## Left to the builder

- Native file layout for the proxy and its cache.
- Exact DTO field names beyond those fixed above.
- Component split and styling for the Browse screens.
- Whether progress publishing uses one effect or a small hook.
- How the app registers the cast handler with the command channel.
