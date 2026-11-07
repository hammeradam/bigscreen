> Superseded 2026-11-07 by the [server reminder plan](2026-11-07-server-show-reminders.md), following user acceptance of checking while the TV app is closed.

# TV show progress and new episode reminders — proposed plan

Date: 2026-11-07. Status: planning complete; implementation has not started.

## Goal and proposed scope

Track watched episodes, show the next unwatched episode, and remind users when followed shows have newly aired episodes. Interpret “Nem episodes” as “new episodes.” Keep the existing local-first, shared TV household library. No new account is required.

Recommend TMDB metadata plus local watch history and in-app reminders. Adding Trakt would introduce account authorization and synchronization without being necessary for this scope. A hosted push service could deliver alerts while the app is closed, but requires a separate backend, notification permissions, and a phone delivery decision. This proposal starts with reminders on app open/resume and while active; it does not promise background delivery while the TV is off.

## API research and decision

Use the existing CatalogClient and catalog transport with the configured TMDB credential:

- [Series details](https://developer.themoviedb.org/reference/tv-series-details): GET /3/tv/{series_id}, for series status, season inventory and upcoming episode metadata. Verify nullable response fields against authenticated fixtures during implementation.
- [Season details](https://developer.themoviedb.org/reference/tv-season-details): GET /3/tv/{series_id}/season/{season_number}, for episode inventory and air dates. Already used by CatalogClient.episodes.
- [Content changes](https://developer.themoviedb.org/docs/tracking-content-changes): optional future refresh optimization; not a personal notification feed.
- [TMDB watchlists](https://developer.themoviedb.org/reference/account-add-to-watchlist) track saved titles; do not use them as episode completion history or a reminder service.

TMDB supplies the required catalog data; no second metadata provider is needed for date-based reminders. An air date is not proof of availability on the configured playback provider or an exact local broadcast time. Display “Aired” / “Expected” rather than “Available to stream.” Exact broadcast-time notifications would require separate schedule research.

## Existing integration points

React/TypeScript, TanStack Query, Zod and persistent library repositories already exist. Extend src/lib/tmdb.ts and src/data/schemas.ts for schedule metadata; preserve src/lib/progress.ts completion rules and src/data/library.ts serialized commands. src/lib/nextEpisode.ts currently advances relative to one episode and permits unknown air dates: use a separate tracking selector so reminder eligibility requires a valid known air date. Integrate TV details in src/features/catalog/Details.tsx and phone details in src/phone/components/BrowseDetails.tsx. Inspect existing native library projection and phone command validation before extending their contracts.

## Product rules and data contracts

Follow is independent of My List. Offer Follow on show details and after first episode playback; do not silently follow every saved title. Existing progress is included when a show is followed. Unfollow stops reminders without deleting watch history.

Persist a versioned followed-show record keyed by TMDB series ID, with followedAt, remindersEnabled and lastSuccessfulRefreshAt. Keep episode completion keyed by series/season/episode using existing playback keys. Do not prune watched history with Continue Watching cleanup. Mark watched/unwatched and mark season watched must be reversible. Provider launch or elapsed wall time never proves completion; external providers need manual marking unless a verified progress contract exists.

Derive next-to-watch as the earliest unwatched regular episode in season/episode order with a known air date no later than today in the configured local timezone. Unknown dates remain “Date unknown”; upcoming dates remain “Expected”; missing next-episode metadata does not imply the series ended. Exclude specials by default and provide an explicit specials section. Count all episodes in batch releases, handle gaps and season boundaries, and distinguish caught up from ended.

On initial follow, show the existing unwatched backlog without creating a flood of alerts. Establish an initial episode-ID baseline only after successful metadata loading. Subsequent newly aired episode IDs create one grouped reminder per show; persist acknowledged episode IDs so refresh, restart, language changes and corrected dates do not repeat alerts. Dismissal does not mark watched. Marking watched removes that episode from active reminders. Turning reminders off clears delivery eligibility, not history.

Refresh followed shows at startup/resume when older than six hours, periodically while active, and on explicit refresh. Use at most two concurrent requests, existing retry/backoff conventions, cancellation and 429 handling. Refresh current/relevant seasons and reconcile season inventories daily; page long histories on demand. Persist snapshots and show last-updated/stale state offline. Never erase history or schedule snapshots after failed requests.

## Delivery milestones

These milestones explain the implementation order; the single ordered open-work list remains [the backlog](../../backlog.md), item 11. Record completion evidence here as work happens.

### A. Persistent following and episode history

Modify src/types.ts, src/lib/storage.ts, src/data/repositories.ts, src/data/decoders.ts and src/data/library.ts after inspecting repository migrations. Add follow/unfollow and reversible episode/season watched commands. Keep completion history independent from resumable playback retention. Verify migration, restart persistence, repeated commands, undo, legacy progress import and provider bookmark exclusion with Vitest fixtures.

### B. Schedule retrieval and progress derivation

Extend src/data/schemas.ts and src/lib/tmdb.ts; add src/features/shows/schedule.ts and src/features/shows/progress.ts. Define fetchShowSchedule(seriesId, signal) returning a validated snapshot, and deriveShowProgress(snapshot, watchedKeys, today) returning next episode, aired-unwatched count, upcoming episode and series state. Test null/malformed dates, timezone day boundaries, missing seasons, batch releases, specials, gaps, ended shows and missing upcoming metadata. Keep personal keys out of shared catalog cache entries.

### C. Reminder lifecycle and refresh

Add src/features/shows/reminders.ts and src/features/shows/useFollowedShows.ts. Implement baseline, newly aired episode detection, durable acknowledgement and refresh coordination. Test first-follow silence, offline recovery, partial season failures, restart deduplication, rescheduled dates, multiple simultaneous releases, unfollow and reminders off. Use injected clock/transport fixtures; no real API calls in deterministic tests.

### D. TV and paired-phone experience

Add a Followed Shows view with Next to watch, New episodes and Upcoming groups. Details show watched episode indicators, Follow, Reminders, Mark watched/unwatched and reversible season actions. Reuse existing playback launch commands. Extend the host-owned library snapshot and validated phone commands so both surfaces show the same state; the phone must not keep a competing history. Verify remote focus/Back restoration, long titles, large text, empty/loading/offline states, concurrent phone edits and rejected commands using browser and Direct integration tests.

### E. Release and physical acceptance

Run npm run check:types, npm run lint, npm test, npm run build, npm run build:phone, npm run test:browser, npm run test:direct and npm run test:native. Record each command and result. Verify real TMDB nullable fields and schedule fixtures without exposing credentials. Obtain explicit user sign-off for TV navigation, phone agreement, restart persistence, manual provider completion and reminders after a real date transition. Automated checks cannot close physical TV/phone/provider acceptance.

## Planning verification

Read existing catalog, progress, next-episode and library code and package scripts; checked official TMDB series, season, watchlist and changes documentation on 2026-11-07. Documentation-only change: no application behavior changed and no device/provider checks were claimed. Implementation and every delivery milestone remain open.
