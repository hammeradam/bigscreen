# Catalog browsing iteration

Goal: complete the existing full-catalog discovery work with usable remote controls and reliable pagination.

Approach: reuse CatalogClient.genres/discover already in the workspace. Extract Browse into a dedicated component. Query changes remount its results child so old responses cannot mix with a new genre/sort; only successful requests advance the page cursor. Genre errors remain independent. Keep current focus IDs where applicable, compact header, and upward-scroll behavior.

- [x] Add browser regressions: starter sort/filter, genres absent from initial results, retry page 2 without skipping, genre-list failure, obsolete query isolation and remote access.
- [x] Extract Browse, expose all genres and four sorting options, add result summary and loading/error states.
- [x] Preserve focus when More titles becomes retry or completes; focus the first appended title after successful pagination.
- [x] Correct the stale starter-catalog test expectation to match all existing science-fiction entries.
- [x] Run unit/build/browser checks, inspect the new browsing layout, request independent review, update roadmap and README.

Constraints: no new dependencies, retain existing work, no installation/deployment, support Chromium 76 and 1080p/4K.

## Execution record — 2026-10-29
Implemented the tasks above and added a deterministic clock-controlled regression for delayed page focus overriding user input. It failed before the App focus guard and is included in final verification. Buttons use aria-disabled with guarded handlers during pagination requests, preserving remote focus. Initial tests demonstrated that native disabled buttons lost focus on retry.

The independent reviewer identified a remote reachability failure, then could not finish due to a tool usage limit. The primary agent traced the failure to the delayed initial-focus race, added a regression and reviewed the remaining state transitions directly. Concurrent test runs also collided in the shared test-results directory; final verification runs serially under one owner. Browser screenshots were inspected at 1080p; the corresponding 4K capture is saved alongside it. No TV installation or live-account validation performed.

Final verification: 18 unit tests and all 42 browser tests passed; production build and git diff --check passed. The browser suite covers both 1080p and 4K, the initial-focus race, full-genre remote reachability, retry page retention, late-response isolation, and existing playback/navigation behavior.
