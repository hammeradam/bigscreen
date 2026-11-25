# Companion diagnostics — 2026-11-14

Implementation complete. Physical phone/TV/provider acceptance and installation
remain pending; no TV check is claimed passed.

The phone companion now has a Diagnostics button below its controls. It opens
live player/provider/transport details, resolution, position/duration, frame
counters and sample age, plus timestamped TV and phone logs, Errors only and
Export JSON. Closing the view or hiding the page stops requests; pending
requests are cancelled. Older hosts show a readable unavailable message and
retain working remote controls. Logs remain available after a disconnection.

GET `/api/diagnostics` applies existing pairing, expiry, active-session and
rate-limit rules. Its journal projection excludes process/health samples,
private text and raw native exception strings, including the previous run.
The phone stores at most 200 entries in memory, retaining command categories
and HTTP status, never text, credentials, source URLs or request bodies. Export
uses normalized fields and separately records HTTP and telemetry freshness.
The native journal remains bounded to 32 entries per history per run.

Review found and fixed two issues: provider web fallback was incorrectly
reported as inactive while a returned provider was reported as active; export
freshness omitted telemetry age. Regressions reproduced both before the fixes.
Current mode/playback now governs the player label, web fallback does not
reuse native video dimensions, and stale metrics mark the report stale.

## Verification

All commands below exited 0 in their final runs:

- `npm test`: 267 tests passed across 49 files, including 5 diagnostics unit
  tests. The initial diagnostics run failed because its module was missing;
  review regression later failed on the closed-provider activity assertion.
- `npm run test:native`: 1035 HTTP integration checks and 37 policy/bounds
  checks passed. Includes unpaired/revoked/sleeping access, read-only endpoint,
  actual journal response and native exception privacy. Initial access
  regression failed at “paired phone can read diagnostics”; privacy regression
  failed before PhoneSnapshot existed. Existing CS8602 warning remains in
  NetworkDeviceControls.cs:93 in the test project.
- `npm run build:phone && npx playwright test --config playwright.direct.config.ts tests/direct/diagnostics.spec.ts tests/direct/phone.spec.ts`:
  phone build succeeded and all 60 tests passed (58 existing phone tests and
  2 diagnostics tests). This preceded the two review corrections.
- `npx playwright test --config playwright.direct.config.ts tests/direct/diagnostics.spec.ts`:
  final 2 tests passed after review fixes and extended assertions. Covers live
  resolution, errors-only filtering, sanitized JSON download, stale telemetry
  export, provider fallback/return, released player, mobile horizontal bounds,
  hidden-page pause/resume, stop on exit and unavailable older host. The stale
  export assertion reproduced stale:false before correction. One intermediate
  run hit an ambiguous text locator; the final locator targets the player row.
- `npm run check:types`: passed.
- `npx eslint src/phone/App.tsx src/phone/useRemote.ts src/phone/core/transport.ts src/phone/core/diagnostics.ts src/phone/components/Diagnostics.tsx tests/phone-diagnostics.test.ts tests/direct/diagnostics.spec.ts --max-warnings 0`:
  passed. Renamed the local status prop to avoid a parser false positive from
  a status property inside a TypeScript type assertion in the effect.
- `npx prettier --check src/phone/App.tsx src/phone/useRemote.ts src/phone/core/transport.ts src/phone/core/diagnostics.ts src/phone/components/Diagnostics.tsx src/phone/phone.css tests/phone-diagnostics.test.ts tests/direct/diagnostics.spec.ts`:
  passed.
- `npm run build:direct`: app/phone builds passed, 1035 native integration
  checks passed, both Tizen builds reported 0 warnings and 0 errors. Existing
  Vite large-chunk advisory remains for the TV bundle. Produced
  `artifacts/CineSphere-Direct-0.1.0-dev.tpk` with default development signature.
- `git diff --check`: passed.

Concurrent work recorded an intermediate diagnostics red test/TS2554 in the
backlog. Both were resolved by the mode-aware summary fix; final unit, type
and production build results above supersede that transient observation.

## Physical acceptance

After signing/installing the updated app, pair a phone and check actual
playback resolution and stage changes, buffering/errors, fallback and Back,
connection loss/recovery, and report download on the phone browser. Explicit
user sign-off is required. Details not reported by a provider's web player
remain unavailable; bitrate, codec, HDR and frame rate are not inferred.
