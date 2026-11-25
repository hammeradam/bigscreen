# Intermittent Continue Watching investigation — 2026-11-22

Status: investigation complete. No runtime fix or installation performed.
User requested an autonomous investigation without questions. Existing workspace
changes, including the November 15 startup repair, were preserved.

## Findings, in recommended repair order

1. **Retry reopens the startup overwrite race (reproduced).**
   `useVideoPlayback.ts:25` initializes its persistence gate once per component.
   `Player.tsx:258` reloads/recreates the media engine on Retry without resetting
   it. After a successful resume to 8 seconds, the fixture dispatches an error,
   clicks Try again, and models an early finite-duration `timeupdate` followed
   by `pause` before metadata. These samples are now accepted; the saved position
   becomes **0 seconds**, failing the desired `>= 8` assertion. The added test
   verifies that the retry sample actually fired before declaring the failure
   expected. The HLS playback/engine reload is real; error and early sample order
   are controlled. This demonstrates vulnerability to that sequence, not proof
   the TV emitted it in the user's incident.

2. **Resume seeks are assumed successful (reproduced with a controlled engine fault).**
   `useVideoPlayback.ts:114–115` assigns `currentTime` and immediately marks
   initialization complete. It does not verify `seeked`, the resulting position,
   or seekable ranges, and does not retry a discarded seek. A fixture drops just
   the first nonzero assignment, then uses ordinary HLS playback. The saved
   8-second target is missed: playback reaches only **4.925038 seconds** by the
   assertion deadline, having started at the beginning. Later samples can replace
   the target. This proves missing recovery if an engine discards the assignment;
   it does not establish that the actual Tizen engine does so. Ordinary startup
   seeks pass. Preserve a stable intended target and gate persistence until the
   observed position confirms it, with bounded retry/error handling.

3. **Vidy fallback lacks native resume enforcement (source finding).**
   `src/lib/providers.ts:46–51` converts Vidy's timestamp from `startAt` to
   `progress`. `HostController.cs:723` only parses `startAt`. Therefore Vidy's
   `progress=125` leaves `pendingResume` null and skips the native confirmation /
   retry logic at `HostController.cs:515`. If the provider itself ignores the URL
   position, fallback playback can start at zero and publish it. This concerns
   provider-page playback, not the captured HLS path, which resumes separately
   in `useVideoPlayback`. The provider ignoring its parameter is conditional;
   it was not tested live. Add provider-specific parsing and native regression
   coverage. The existing native tests cover VidSrc `startAt=125` and `startAt=0`.

The November 15 guard already prevents early samples before the *first*
metadata initialization. Both ordinary Continue and Start over still pass.
Its repair record said no build was installed at that time. Today's installed
build could not be checked, so deployment status is an additional uncertainty,
not an established cause.

## Reproductions and verification

The two new scenarios in `tests/browser/vidy-resume.spec.ts` are explicitly marked
expected failures immediately before their affected assertions. They assert the
desired resume behavior; they do not make the broken behavior a passing contract.
Repair #29 must remove those annotations. A future fix will produce an unexpected
pass until the annotations are removed.

- `npx playwright test tests/browser/vidy-resume.spec.ts --output /tmp/cinesphere-cw-investigation`:
  exit 0; 2 ordinary passes, 2 expected failures (4 accepted test outcomes).
- `npx playwright test tests/browser/vidy-resume.spec.ts tests/browser/playback-regressions.spec.ts tests/browser/continue-watching.spec.ts --output /tmp/cinesphere-cw-investigation-final --reporter=json > /tmp/cinesphere-cw-investigation-results.json`:
  exit 0; 26 accepted outcomes: **24 ordinary passes, 2 expected failures**;
  zero unexpected failures, skipped tests or flaky tests. The web server's
  production build passed. Existing chunk-size and Node color warnings remain.
- `npm test -- tests/library.test.ts tests/media.test.ts tests/progress.test.ts`:
  exit 0, 7 tests in 2 files; `library.test.ts` does not exist, so the corrected
  broader command below supplies actual library coverage.
- `npm test -- tests/library-commands.test.ts tests/library-compatibility.test.ts tests/media.test.ts tests/progress.test.ts tests/providers.test.ts`:
  exit 0, 18 tests in 5 files passed.
- `npm run check:types`: exit 0.
- `npx eslint tests/browser/vidy-resume.spec.ts --max-warnings 0`: exit 0.
- `npx prettier --check tests/browser/vidy-resume.spec.ts`: exit 0.
- `git diff --check`: exit 0 (rerun after documentation updates).
- `sdb devices`: exit 0, no connected devices. No live diagnostics obtained.

Only test coverage and documentation changed in this investigation. No physical
TV, phone or provider check is claimed passed. Investigation is finished;
implementation is backlog #29 and physical acceptance remains #26.

## Subsequent repair

All three identified issues were implemented and verified after the user
requested fixes. The expected-failure annotations are removed. See
[repair evidence](2026-11-22-resume-reliability-fix.md); the investigation above
is retained as the historical pre-fix record.
