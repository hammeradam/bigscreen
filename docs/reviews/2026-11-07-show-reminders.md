# Show progress and episode reminders — 2026-11-07

Implemented in the existing workspace on feat/show-progress-reminders. Existing unrelated work was preserved. Pairing.tsx no longer contained conflict markers when implementation resumed; it passed type checking without another edit to that component.

## Behavior

TV details offer Follow/Unfollow and reminder preferences independently of My List, plus an aired-unwatched count and next episode. Home has a Following shelf and a grouped new-episode inbox. Episodes have durable watched history; deleting a resume row and partial rewatch playback do not erase completion. Existing completed records are imported. Aired episodes can be marked as a season with Undo; future and unknown-date episodes are excluded from bulk marking. Paired phones can follow/unfollow and explicitly mark selected episodes watched/unwatched through validated TV commands. The TV owns the history.

The optional service uses Node 24+ native TypeScript and SQLite. Its authenticated API stores hashed household credentials, versioned follow state, episode baselines, acknowledgements, snapshots and worker leases. The independent hourly checker detects newly aired regular episodes, including batches, and deduplicates retries. Metadata is shared across households and expires after six hours. Dates use household timezones. Reminders describe airing, not provider availability or exact release times.

The native TV proxy stores the raw service credential in the app private data directory and never returns it to the WebView/phone. It requires an HTTPS service origin, disables redirects and bounds response size/time. Follow state and dismissal acknowledgements survive outages and restart. Synchronization sends 200-record chunks and preserves unfollow tombstones; cached inboxes are filtered against current local history and preferences while offline.

## Review and regression fixes

A focused independent review found oversized synchronization and stale offline reminders. Both received failing regression tests and fixes. Additional checks caught a metadata cache timestamp being extended on cache reads and a missing restart flag serialized as null being mistaken for an explicit playback choice. These were fixed and their failing tests rerun. The new follow control was moved into the existing action row after a browser test caught episodes dropping below the first screen.

Earlier concurrent Playwright runs collided in their shared artifact directory. Final verification runs the release-check script sequentially. A phone integration assertion was corrected to check actual TV storage: browser-hosted Direct tests have no packaged WebView message bridge. Native tests separately check the public following projection and private credential behavior.

## Delivery choices

The existing dirty checkout was retained on a feature branch so integration uses current library/provider work; no unrelated changes were committed or discarded. Node built-in SQLite avoids a new runtime dependency; this requires Node 24+ on the eventual host. Versioned desired-state synchronization sends the latest follow state rather than replaying intermediate toggles; revision checks and persistent tombstones protect retries.

The user selected deployment preparation only. Docker/Compose, hourly systemd service/timer templates, an empty secret-environment example and setup/backup/rollback guidance are in [deployment/reminders](../../deployment/reminders/README.md). The container build and deployment have not run; Docker is unavailable locally. No host, DNS, TLS certificate or TMDB service credential was provisioned.

## Verification

Final `npm run check` exited 0. Its constituent commands returned:

- `npm run check:types`: exit 0.
- `npm run lint`: exit 0.
- `npm run check:format`: exit 0.
- `npm test`: exit 0, 40 files and 218 tests passed.
- `npm run build`: exit 0; Vite reports the main chunk slightly exceeds its 500 KB warning threshold.
- `npm run test:browser`: exit 0, 143 tests passed.
- `npm run test:direct`: exit 0, includes `npm run build` and `npm run build:phone`; all 58 tests passed.
- `npm run test:native`: exit 0, 870 direct HTTP integration checks and 29 native policy/bounds checks passed.

`git diff --check` exited 0; conflict-marker search across src/native/tests returned no matches (rg exit 1). `npx prettier --check server/reminders/*.ts deployment/reminders/compose.yaml` exited 0.

 The standalone server CLI smoke test already passed startup, health, enrollment and authenticated inbox access against a temporary SQLite database. It shut down and removed its temporary data afterward. Server TypeScript/deployment YAML formatting checks passed.

Physical TV/phone/provider acceptance, real TMDB credential checks and hosted scheduler/HTTPS/backup-restore validation remain pending. No physical check is signed off. Phone push notifications remain outside this release. Specials remain excluded from tracking; the existing provider/playback contracts support regular seasons.
