# TV show progress and server episode reminders — proposed plan

Date: 2026-11-07. Status: software implemented and automated checks passed; deployment preparation only, hosted and physical validation pending.

## Goal and proposed scope

Track watched episodes, show the next unwatched episode, and remind users when followed shows have newly aired episodes. Interpret “Nem episodes” as “new episodes.” Keep the existing local-first, shared TV household library. No new account is required.

Use TMDB metadata, local watched history and an always-on reminder service. The user accepted server-based checking on 2026-11-07. The service checks even when the TV app is closed or the TV is off. The first delivery surface is a persistent inbox fetched when the app opens; phone push is a later delivery choice, not included in this release. No TV background execution is required.

Architecture proposal: a small TypeScript HTTP service and scheduled worker with a durable SQL database, deployed to an always-on HTTPS host. Hosting provider and deployment target remain to be selected before deployment; no infrastructure has been provisioned. Keep the scheduler adapter replaceable and use the project's existing TypeScript/Zod conventions. Avoid adding a third-party tracking account.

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

The server checks due followed shows hourly, sharing metadata requests across households and refreshing each show no more than once per six hours normally. Reconcile season inventories daily and load relevant season episodes, not just next_episode_to_air, so batch releases and missed scheduler runs are detected. Use two concurrent TMDB calls initially, bounded retries with jitter, request timeouts and 429 backoff. Commit a new snapshot only after all required requests succeed. The app refreshes the inbox at startup/resume and every 15 minutes while active, with explicit refresh available. Offline mode uses cached schedules and reminders.

## Server contracts, ownership and reliability

The TV remains authoritative for watched history. Sync only followed series IDs, reminder preferences, household timezone and reminder acknowledgements. Filter watched episodes locally on retrieval; this means the server inbox may contain already-watched episodes until the TV filters it. Future phone push must address watched-state synchronization before claiming personalized unwatched alerts.

Provision a random household credential over HTTPS; store only its hash server-side and keep the raw credential in native private storage. Do not expose it through phone snapshots, URLs, diagnostics or logs. The paired phone uses the existing authenticated TV transport. No email/login is required initially; cross-install recovery is out of scope, so reinstalling requires re-enrollment. Rate-limit enrollment and authenticated API calls. Use a server-managed TMDB credential supplied at deployment, never upload the user's TV catalog token.

Proposed API under /v1: PUT /follows/{seriesId} with remindersEnabled and clientRevision; DELETE the same route with revision; GET /inbox?cursor=... returning items and server cursor; POST /inbox/ack with episode IDs and an idempotency key; DELETE /household to revoke access and delete household data. Authentication scopes every operation to one household. Reject stale revisions, unknown fields and invalid IDs. Sync an ordered durable client outbox before fetching the inbox on reconnect; preserve unfollow tombstones until acknowledged so an offline change cannot resurrect a subscription.

Persist households, subscriptions, catalog snapshots, baseline episode IDs, reminder episodes, acknowledgements and job leases. Use a unique (householdId, seriesId, episodeId) reminder constraint. Baseline only on the first complete successful schedule fetch for a new follow; never advance baseline on partial failures. Workers acquire expiring leases and transactionally insert reminders and update episode state, making overlapping jobs and crash retries safe. Acknowledgement is idempotent and does not change watched status. Unfollow removes active inbox items and subscription eligibility; repeat follow establishes a fresh baseline.

Date-only air dates use household timezone calendar days, with DST tests; do not invent exact broadcast times. Scan newly eligible episode IDs after downtime rather than comparing only the previous next episode. Date corrections update metadata but do not recreate acknowledged reminders. Missing dates produce no reminders. Group episode items by show in the UI while retaining individual episode identity for acknowledgement.

Keep UTC operational timestamps, redact credentials and household identifiers in logs, expose job lag/failure counters and a readiness check, and alert on repeated worker failure. Back up durable data and verify restoration before rollout. On service failure the TV library and manual watched actions keep working; display cached inbox age and retry without losing pending edits. Household deletion removes subscriptions, inbox and credentials; shared public catalog snapshots may remain.

## Delivery milestones

These milestones explain the implementation order; the single ordered open-work list remains [the backlog](../../backlog.md), item 10. Record completion evidence here as work happens. Milestones A–D have implemented regular-season software and passed automated verification. E is limited to deployment preparation by user choice; hosted and physical acceptance remain pending. See implementation evidence below.

### A. Persistent following and episode history

Modify src/types.ts, src/lib/storage.ts, src/data/repositories.ts, src/data/decoders.ts and src/data/library.ts after inspecting repository migrations. Add follow/unfollow and reversible episode/season watched commands. Keep completion history independent from resumable playback retention. Verify migration, restart persistence, repeated commands, undo, legacy progress import and provider bookmark exclusion with Vitest fixtures.

### B. Schedule retrieval and progress derivation

Extend src/data/schemas.ts and src/lib/tmdb.ts; add src/features/shows/schedule.ts and src/features/shows/progress.ts. Define fetchShowSchedule(seriesId, signal) returning a validated snapshot, and deriveShowProgress(snapshot, watchedKeys, today) returning next episode, aired-unwatched count, upcoming episode and series state. Test null/malformed dates, timezone day boundaries, missing seasons, batch releases, specials, gaps, ended shows and missing upcoming metadata. Keep personal keys out of shared catalog cache entries.

### C. Server scheduler, authenticated sync and reminder lifecycle

Create server/reminders/{api,worker,repository,schedule}.ts, SQL migrations under server/reminders/migrations/, and tests under server/reminders/tests/. Define validated API schemas shared with src/features/shows/reminderSync.ts. Add server package scripts for migrations, unit/integration tests, worker execution and startup; document exact commands in the implementation record. Use a temporary real database for transaction/lease/uniqueness tests, injected clock and fake TMDB transport. Test cross-household access rejection, revoked credentials, stale revisions, duplicate requests, first-follow silence, concurrent workers, crash retries, downtime catch-up, partial fetch failure, rescheduled dates, DST, batch releases and deletion.

Add src/features/shows/reminders.ts and src/features/shows/useFollowedShows.ts for local inbox filtering and cache state. Add native secure credential storage and an ordered durable sync outbox. Test offline follow/unfollow ordering, restart recovery, acknowledgement retry, local watched filtering, token redaction and keeping the existing library functional during service failure. Deployment configuration must run the scheduler independently from HTTP traffic.

### D. TV and paired-phone experience

Add a Followed Shows view with Next to watch, New episodes and Upcoming groups. Details show watched episode indicators, Follow, Reminders, Mark watched/unwatched and reversible season actions. Reuse existing playback launch commands. Extend the host-owned library snapshot and validated phone commands so both surfaces show the same state; the phone must not keep a competing history. Verify remote focus/Back restoration, long titles, large text, empty/loading/offline states, concurrent phone edits and rejected commands using browser and Direct integration tests.

### E. Server deployment, release and physical acceptance

Select the hosting target, provision HTTPS and database backups, deploy migrations and worker, and verify health, scheduler invocation, secret injection, rollback and database restore. Record the server package test/build commands and results once created. Run npm run check:types, npm run lint, npm test, npm run build, npm run build:phone, npm run test:browser, npm run test:direct and npm run test:native. Record each command and result. Verify real TMDB nullable fields and schedule fixtures without exposing credentials. Obtain explicit user sign-off for TV navigation, phone agreement, restart persistence, manual provider completion, server catch-up after TV-off time, and reminders after a real date transition. Automated checks cannot close physical TV/phone/provider acceptance.

## Planning verification

Read existing catalog, progress, next-episode and library code and package scripts; checked official TMDB series, season, watchlist and changes documentation on 2026-11-07. Documentation-only change: no application behavior changed and no device/provider checks were claimed. Implementation and every delivery milestone remain open.

2026-11-07 revision: user accepted server checking; replaced local-only architecture with server scheduler and durable inbox. Planning check: git diff --check exited 0. No code or infrastructure changed.

## Implementation evidence — 2026-11-07

Started on feat/show-progress-reminders while preserving the existing dirty workspace. Ruling: used a feature branch in place because the uncommitted app/library changes are the integration baseline; no unrelated changes committed or discarded.

A in progress: repository follow records persist revisions and unfollow tombstones in the existing settings store, avoiding an IndexedDB version bump. Episode completion writes atomically with progress into independent history; resume deletion preserves it. Provider launch bookmarks do not erase completed history. Remaining: legacy history import, season commands/undo, query command integration and UI.

B in progress: pure deriveShowProgress selector handles aired/unwatched regular episodes, future episodes, invalid/unknown dates and ended/caught-up states. Remaining: TMDB schedule retrieval and cache integration.

Evidence: tests/show-tracking.test.ts initially failed for missing repository APIs; tests/show-schedule.test.ts initially failed for missing selector. Both now pass. `npm test` exited 0: 36 files, 196 tests passed. Focused `npx eslint src/data/repositories.ts src/features/shows/progress.ts tests/show-tracking.test.ts tests/show-schedule.test.ts --max-warnings 0` exited 0. `npm run check:types`, `npm run lint` and `npm run build` failed on merge-conflict markers in unrelated src/phone/components/Pairing.tsx; left untouched. No deployment, browser, native or physical acceptance claimed. Integration verification is blocked pending resolution of the shared workspace conflict.

### Continuation — 2026-11-07

Conflict recheck: no conflict markers remain in src/native/tests; current Pairing.tsx already reconciled before this continuation. TypeScript verification passed without editing it.

A/B: completed-history import and rewatch preservation added; shared TMDB schedule loader validates complete season responses and bounds season fetches to two. TV following and progress summary connected. Season bulk actions/undo remain pending.

C/D: SQLite-backed household service, authenticated API, versioned follow batch sync, baseline/deduplicated reminder worker, cached metadata expiry, durable dismissal retries and native private credential proxy added. TV connection controls and home inbox connected; paired-phone follow/unfollow uses validated TV commands and host-owned following projection. Deployment instructions and independent serve/check commands added. Ruling: use Node 24+ built-in SQLite and native TypeScript execution to avoid another runtime dependency; schema v1 is created by idempotent startup DDL, rather than a separate migration runner. Later schema versions require explicit migrations. Ruling: sync current versioned desired-state records including durable unfollow tombstones, rather than replaying every intermediate toggle; this avoids resurrecting removed subscriptions and allows idempotent retries.

Tests added for API authorization/validation, household isolation, batch releases, first-follow baseline, worker retries/cache expiry, schedule partial failures, offline dismissal retries, provider bookmarks, legacy import and partial rewatches. `npm run test:native` passed 865 HTTP integration checks and 29 policy checks (existing nullable warning in NetworkDeviceControls.cs). `npm run test:browser -- tests/browser/show-tracking.spec.ts` passed 1 test. Full final verification still pending. No deployment or physical acceptance claimed.

### Implementation continuation and deployment scope

Season bulk marking/Undo, durable history-aware toggling, the home Following shelf, reminder preferences and grouped inbox are implemented. Paired phones can follow and mark selected episodes watched/unwatched; host progress projection includes durable history after resume cleanup. The null-restart cast regression found by Direct tests is fixed. Review findings for long sync histories and offline filtering are fixed with regressions. Worker lease checks now advance with elapsed time and reject stale results.

User chose deployment files only; no infrastructure or credentials were provisioned. Deployment templates and guidance are in deployment/reminders. Physical acceptance and hosted/TMDB verification remain pending. Existing season-zero provider restrictions remain in force; tracking covers regular episodes. Final automated results are recorded in docs/reviews/2026-11-07-show-reminders.md. Earlier progress notes above are historical; latest status is this section and that record.

Final verification: `npm run check` exited 0: 218 unit tests, 143 browser tests, 58 Direct-host tests, 870 HTTP integration checks and 29 native policy checks passed. Type, lint, formatting and production builds passed. See the implementation record for commands and remaining release acceptance.
