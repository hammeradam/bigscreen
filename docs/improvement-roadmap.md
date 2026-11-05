# CineSphere improvement roadmap

> **Status (2026-11-04):** this file records completed phases and their
> validation. The code backlog below was superseded by the
> [2026-11-01 code-quality plan](superpowers/plans/2026-11-01-code-quality-improvement.md);
> all open work is consolidated in the [ordered backlog](backlog.md).

Reviewed 2026-10-23. Baseline at that date: TypeScript, 9 unit tests and 16 browser tests passed; physical TV/provider behavior was unverified (later validated — see [device validation](reviews/2026-10-30-device-validation.md)).

## Phase 1 — playback reliability (implemented 2026-10-23)

- Provider-aware Resume: only native playback may claim timestamp resume.
- Direct native resume from saved sources, including Continue Watching regardless of preferred provider.
- Keep source editing and start-over available; missing/invalid saved sources open the source dialog.
- Shared external-player controls and recovery: explicit Enter player focus, loading/slow status, reload, native fallback, stop on app hide, manual reload after return.
- Regression coverage for all of these behaviors.

Validation: 9 unit tests and 26 browser tests passed; TypeScript and production build passed. Independent review completed. See [implementation record](superpowers/plans/2026-10-23-playback-phase-1.md).

## Catalog browsing — implemented 2026-10-29

- Completed the existing client support for full-catalog genre filters and year/rating sorting in the browsing UI.
- Added labeled horizontal Genre and Sort by controls, loaded-title counts, independent genre retries and stale-response isolation.
- Pagination advances only after success; retry retains the page and query, and new results receive focus.
- Fixed delayed page focus overriding quick remote input.
- See [the implementation record](superpowers/plans/2026-10-28-catalog-iteration.md).

## First-run connection — implemented 2026-10-29

- Removed the shipped starter movie/episode catalog; sample data now exists only in test fixtures.
- Added welcome and guided TMDB Read Access Token setup with direct validation, show/hide, retry, cancellation, persistence, and disconnect handling.
- Existing configured devices skip setup. Connection edits in Settings validate before saving and cancel on exit.
- Expanded horizontal navigation spacing and prevented background Home loading from moving focus on other pages.
- See [onboarding plan](superpowers/plans/2026-10-29-onboarding.md).

## Remember your place — completed

- Back restores search, keyboard, filters, sort, loaded pages, scroll and focused title without refetching.
- Shelf restoration handles a changing Continue Watching row; explicit tab navigation resets the view.
- Session-only route memory; connection/language changes invalidate prior results.
- Verified with 21 unit tests, 55 browser tests and production build.

## Functionality backlog

- Completed: native controls hide after three idle seconds and restore on remote/pointer input; pause, buffering and prompts stay visible.
- Completed: episode availability guards and season/series continuation.
- Completed: watched/unwatched title and episode controls, including Continue Watching Undo.
- Direct phone companion feature ideas: [backlog](direct-phone-ideas.md). Not committed scope.

## Code backlog

- Done (Task 3): unify native/external playback into a discriminated session model with explicit provider capabilities.
- Done (Task 10): extract Home, navigation/focus and playback orchestration from App; Browse is a dedicated component.
- Done (Tasks 5–6): typed validation of TMDB responses, cancellation of obsolete requests, bounded/pruned cache.
- Done (Task 12): `scripts/build-tv.sh` and `scripts/release.mjs` separate packaging from signing and installation, reject unsigned or development packages, record a content-derived build manifest, keep a rollback copy, verify the running build, and support the [TV acceptance checklist](acceptance.md). Physical acceptance remains a device step, not a desktop test.
- Ongoing: keep README/provider documentation synchronized with actual behavior.

## Suggested order after phase 1 (completed)

1. Native player viewing experience and series continuation — done.
2. Catalog filtering and browsing — done.
3. Broader state/data refactoring — done; portable release packaging is done, with physical acceptance recorded separately.

Scope excludes live provider integration guarantees, timestamp synchronization with third-party iframes, TV installation and publishing.
