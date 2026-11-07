# Phone library — 2026-11-06

Implemented the approved My List and Continue Watching scope in the existing
phone Browse screen. The TV app publishes display metadata and episode
coordinates, capped at 500 items per collection. The native host retains a
cloned, in-memory snapshot and serves it through authenticated GET
`/api/catalog/library`, independently of external catalog credentials. Host
handover accepts only the app document, ignores provider documents, and bounds
snapshot size and collection counts. No phone library writes or second source
of truth was introduced.

Continue Watching uses the TV's unfinished-progress predicate and newest-first
order. Play on TV uses the existing cast command and preserves episode
coordinates. Details remain available through the existing catalog path. A
Refresh library button fetches current TV state; provider mode disables casting.
An empty collection explains how to populate it on the TV.

Verification completed:
- `npx vitest run tests/phone-handover.test.ts`: 9 passed, including filtering,
  ordering, minimal metadata and episode coordinates.
- `npm run test:native`: exit 0; 831 direct HTTP integration checks and 29
  native policy/bounds checks passed. Includes pairing, GET-only library access,
  snapshot lifetime and operation without catalog credentials.
- `npm run build`: exit 0 after correcting ES target compatibility in the new test.

Final UI checks completed:
- `npm run check:types`: exit 0.
- `npm run lint`: exit 0, no warnings.
- `npm run check:format`: exit 0, all matched files formatted.
- `npm run build:phone`: exit 0.
- `npx playwright test --config playwright.direct.config.ts tests/direct/phone.spec.ts --grep 'browse|library'`: 7 passed. Covers movie and show casting, player-mode
  restrictions, return navigation, library refresh/empty state, repeated filter
  selection and exact Continue Watching episode coordinates at phone viewport.
- `git diff --check`: exit 0.

An initial run found a transient stale catalog list while switching collections;
clearing the visible results at selection fixed it. The final run above passed.

Physical phone/TV acceptance: pending explicit user sign-off. No device or
provider check is claimed as passed. Existing device-acceptance backlog items
remain open.
