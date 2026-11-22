# Contextual playback actions

Intro visibility/focus design superseded 2026-11-14 by
[early Skip intro](2026-11-14-early-skip-intro.md). Credits behavior remains current.

2026-11-14. Scope supplied by the user: show and focus Next episode when an
episode has a credits-start marker and a next episode; also focus Skip intro
when shown. This is a small extension of the existing controls.

Design: reuse the footer Next episode action and keep chrome visible during
validated credits ranges. Focus once on entry, including late metadata and
resuming/seeking into credits. Moving away remains possible. Seeking out resets
the entry; menu, buffering, error and ended states defer credit focus. Skip
intro focuses on mount and retains its existing cleanup/focus restoration.
No early autoplay or new controls. Null credits end means video duration.
Credits and intro validation are independent; malformed credits cannot remove
valid intros. Retain episode/release validation and one bounded request/cache.

Approach: reuse existing footer/chrome rather than duplicate an action overlay;
this preserves remote navigation and layout. Work in the current feature branch
because the existing uncommitted player/intro implementation is required by this
change. Preserve all unrelated edits; no commits or device installation.

Execution: test-first, inline. The single open-work list is docs/backlog.md #23.
Add parser and player regressions, observe failures, implement shared metadata
and focus behavior, then run unit/browser/static/build checks and review.
Physical TV timing/navigation acceptance requires explicit user sign-off.

Status: implementation, automated verification and independent review complete.
Physical TV acceptance remains in docs/backlog.md #23. Baseline relevant files copied to /tmp/bigscreen-credits-baseline
for scope-specific review; current branch feat/opensubtitles-search.

Progress: implementation and focused regression checks complete; broader player
checks and review in progress. `npx vitest run tests/intro-segments.test.ts`
exited 1 before the credits parser existed, then 0 (7 passed). The three new
behavior regressions initially failed for missing intro focus and credits
reveal/focus. `npx playwright test tests/browser/skip-intro.spec.ts` now exits 0
(12 passed). The re-entry test now waits for the seek-out render before seeking
back in, and advances the mocked clock for the deferred focus callback.
`npm run lint` exited 0; `npm test` exited 0 (270 tests, 49 files).
The initial browser webServer build failed while the test imported the not-yet
implemented credits parser; the subsequent behavioral RED run reached all three
expected assertions. No physical checks or deployment were performed.

Final verification — 2026-11-14:

- `npx vitest run tests/intro-segments.test.ts`: exit 0, 7 passed (also
  independently rerun by the reviewer with `npm test -- tests/intro-segments.test.ts`).
- `npm test`: exit 0, 270 passed across 49 files.
- `npx playwright test tests/browser/skip-intro.spec.ts`: exit 0, 12 passed.
  Covers intro automatic focus/manual navigation/restoration, stable pointer
  position, credits idle reveal and persistent visibility, focus once/re-entry,
  remote activation, missing markers/next, delayed markers, menu deferral,
  buffering recovery, error focus and stale episode lookup cancellation.
- `npx playwright test tests/browser/cleaner-viewing.spec.ts tests/browser/stream-subtitles.spec.ts tests/browser/review-fixes.spec.ts tests/browser/ui-refinement.spec.ts tests/browser/audio-tracks.spec.ts tests/browser/opensubtitles.spec.ts`:
  exit 1, 35 passed, one failed: existing intermittent settings-provider focus
  assertion (also recorded in the skip-intro implementation plan). No settings
  files changed. `npx playwright test tests/browser/ui-refinement.spec.ts --grep
  'settings provider guidance follows the selection and language has context'`:
  exit 0, 1 passed on isolated rerun.
- `npm run check:types`: exit 0.
- `npm run lint`: exit 0.
- `npx prettier --check src/lib/introSegments.ts src/features/playback/useIntroSegments.ts src/features/playback/Player.tsx src/features/playback/SkipIntroButton.tsx tests/intro-segments.test.ts tests/browser/skip-intro.spec.ts`:
  exit 0, all matched files formatted.
- `npm run build`: exit 0 (existing large-chunk warning).
- `git diff --check`: exit 0, including final documentation changes.

Independent scoped review of the saved before/after diff found no actionable
bugs or regressions. No commits, TV installation, live-provider alignment check
or physical-device acceptance performed. Existing video-end autoplay is unchanged.
