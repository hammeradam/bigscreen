# Early Skip intro

2026-11-14: user requests Skip intro visible until intro end, including before
its start, and automatic focus at the start. This supersedes the intro-only
visibility/focus behavior in the contextual playback actions plan.

Small change using the existing button, metadata and styling. Select the first
validated intro whose end is after the playback clock for visibility and seek;
use actual in-range membership separately for automatic focus. Focus once on
entry (including resuming/seeking into a range or late data); early appearance
does not take focus. Menus/errors/buffering retain the existing guard behavior.
No extra requests or guessed ranges. Keep the existing credits behavior.

Implementation inline in the current workspace because prior uncommitted
player work is required. Single ordered open-work entry: docs/backlog.md #24.
Test first: early visibility/no focus, early activation, start-boundary focus,
no repeated focus, and disappearance/end focus restoration. Then run unit,
focused player browser, type/lint/format/build checks and scoped review.

Status: implementation, automated verification and scoped review complete.
Relevant baseline saved to /tmp/bigscreen-early-intro-baseline.
No device acceptance or deployment implied.

Progress: implementation complete, browser checks/review in progress. The new
unit regression initially failed because introToSkip did not exist; it now
passes with all 8 segment tests (`npx vitest run tests/intro-segments.test.ts`,
exit 0). Three browser regressions failed before implementation because the
pre-intro action was absent. `npm run check:types` exited 0.

Verification — 2026-11-14:

- `npx vitest run tests/intro-segments.test.ts`: exit 0, 8 passed after the
  expected RED result for the missing introToSkip helper. Covers pre-start,
  active, exact-end, subsequent intro and no remaining intro selection.
- `npx playwright test tests/browser/skip-intro.spec.ts --grep 'intro action|before its start|early Skip'`:
  before implementation, exit 1, 3 failed on absent pre-intro visibility.
- `npx playwright test tests/browser/skip-intro.spec.ts`: exit 0, 14 passed,
  including early remote activation/pause preservation, no early auto-focus,
  start-boundary focus with idle chrome, manual navigation and existing credits,
  menu/buffering/error/stale lookup regressions.
- `npm test`: exit 0, 271 tests passed across 49 files.
- `npm run check:types`: exit 0.
- `npm run lint`: exit 0.
- `npx prettier --check src/lib/introSegments.ts src/features/playback/Player.tsx src/features/playback/SkipIntroButton.tsx tests/intro-segments.test.ts tests/browser/skip-intro.spec.ts`:
  exit 0, all matched files formatted.
- `npm run build`: exit 0; existing large-chunk warning.
- `git diff --check`: exit 0.

No TV/provider alignment or physical remote checks performed; acceptance
remains tracked under docs/backlog.md #23. No package installed.

Independent review of /tmp/bigscreen-early-intro.diff found no actionable bugs.
The reviewer also reran `npm test -- tests/intro-segments.test.ts`: exit 0,
8 passed. Final documentation `git diff --check` exited 0.
