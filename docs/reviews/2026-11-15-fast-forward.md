# Faster, smoother held seeking — 2026-11-15

The user reported slow, jerky fast-forward and chose to retain hold-to-scan,
release-to-play instead of a press-to-cycle-speed interaction. Implementation
uses the existing React player and applies symmetrically to rewind.

The previous preview advanced fixed 10/20/40-second steps every 400 ms. Its
maximum was 100 media seconds per wall-clock second, and late callbacks lost
travel distance. Increasing the steps alone would retain the visual jumps.
The selected approach derives distance from elapsed time and paints with
requestAnimationFrame, then seeks the media once on release.

Tuning chosen for this implementation: an immediate 10-second tap with a
400 ms grace period; thereafter speed rises continuously from 40x to 600x over
four seconds and stays at 600x. Reversal starts a fresh acceleration curve
from the current target. Repeats do not restart the curve. Release samples the
current elapsed time, including time since the last frame. Focus loss, suspend,
visibility loss and unmount retain cancellation. Phone taps stay immediate.
Chrome activity updates are limited to once per 500 ms rather than every frame.

## Verification

- `npx vitest run tests/seek-acceleration.test.ts`: initially exit 1, three
  failing tests before implementing `seekDistance`; after implementation,
  exit 0, three passed.
- `npm test`: exit 0, 274 tests passed across 49 files.
- `npx playwright test --config /tmp/bigscreen-fast-forward.config.ts tests/browser/cleaner-viewing.spec.ts --grep 'held seeking|dedicated media'`:
  exit 0, three passed. Tests cover updates within 50 ms, precise taps,
  acceleration, reversal, native repeats, immediate phone taps, bounds,
  focus/suspend cancellation, unknown duration and delayed-frame recovery
  with exactly one media seek.
- The first browser attempt exposed real-time drift between key events;
  freezing the test clock made exact timing assertions deterministic. Another
  attempt lost shared trace files and its reused development server. The
  successful runs used an isolated temporary Playwright config: existing
  project config, absolute testDir, port 5187, separate output directory
  `/tmp/bigscreen-fast-forward-results`, and no reused web server.
- `npm run check:types`: exit 0.
- `npx eslint src/features/playback/useHoldSeek.ts src/lib/seekAcceleration.ts tests/seek-acceleration.test.ts tests/browser/cleaner-viewing.spec.ts --max-warnings 0`:
  exit 0.
- `npx prettier --check src/lib/seekAcceleration.ts src/features/playback/useHoldSeek.ts tests/seek-acceleration.test.ts tests/browser/cleaner-viewing.spec.ts`:
  exit 0, all matched files formatted.
- `npm run build`: exit 0; existing large-chunk warning remains.
- Scoped independent review found no actionable issues.

- `npx playwright test --config /tmp/bigscreen-fast-forward.config.ts tests/browser/cleaner-viewing.spec.ts tests/browser/playback-regressions.spec.ts`: exit 0, 29 passed. Vite logged one `Unknown Error: [object Event]` during the recovery tests; no test failed.
- `git diff --check`: exit 0.

Implementation and local verification are complete. No TV installation or physical/provider
acceptance is claimed. A TV session must confirm perceived smoothness and the
acceleration curve using the remote, including reversal and release after a long
hold. Rendering PlayerControls on animation frames needs physical validation.
