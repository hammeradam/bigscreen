# CineSphere improvement roadmap

Reviewed 2026-10-23. Baseline: TypeScript, 9 unit tests and 16 browser tests passed; physical TV/provider behavior unverified.

## Phase 1 — playback reliability (implemented 2026-10-23)

- Provider-aware Resume: only native playback may claim timestamp resume.
- Direct native resume from saved sources, including Continue Watching regardless of preferred provider.
- Keep source editing and start-over available; missing/invalid saved sources open the source dialog.
- Shared external-player controls and recovery: explicit Enter player focus, loading/slow status, reload, native fallback, stop on app hide, manual reload after return.
- Regression coverage for all of these behaviors.

Validation: 9 unit tests and 26 browser tests passed; TypeScript and production build passed. Independent review completed. See [implementation record](superpowers/plans/2026-10-23-playback-phase-1.md).

## Functionality backlog

- Auto-hide native playback controls during viewing; restore on remote input.
- Query the full catalog for genre filters; add year/rating sorting.
- Disable series playback until an episode exists; restore last watched season.
- Mark watched and remove entries from Continue Watching.

## Code backlog

- Unify native/external playback into a discriminated session model with explicit provider capabilities.
- Extract Home, Browse, navigation/focus and playback orchestration from App.
- Typed validation of TMDB responses, cancellation of obsolete requests, bounded/pruned cache.
- Configurable SDK path, signing profile and TV target; separate packaging and installation.
- Keep README/provider documentation synchronized with actual behavior.

## Suggested order after phase 1

1. Native player viewing experience and series continuation.
2. Catalog filtering and browsing.
3. Broader state/data refactoring and portable packaging.

Scope excludes live provider integration guarantees, timestamp synchronization with third-party iframes, TV installation and publishing.
