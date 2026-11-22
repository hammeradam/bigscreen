# Native player refinement implementation plan

**Goal:** Implement the approved [review](../../reviews/2026-11-13-native-player-design-review.md): remove mute, simplify captions, unify seek input.
**Architecture:** Keep seek preview state in useHoldSeek; route dedicated media
keys through that hook and remove the competing immediate-seek listener.
**Stack:** React/TypeScript, Lucide, CSS, Playwright/Vitest.

Execution is inline in the existing checkout; preserve unrelated Vidy changes.
The single ordered open-work list remains docs/backlog.md, item 12.

## Constraints and review focus

Keep 10/20/40-second steps at 0/1/3 seconds and a 400ms cadence. Keep
play/pause state during previews. Synthetic phone taps remain immediate 10s
skips. Media seeks must not act behind dialogs. Cancel on focus loss, suspend,
visibility loss and unmount. Ignore repeated downs until release and preserve
direction reversal, duration bounds, idle wake and focus restoration.

## Execution record

Tests in tests/browser/cleaner-viewing.spec.ts will cover trusted and native
media holds, repeat delivery, release-once, cancellation, synthetic taps and
bounds. Existing stream-subtitles.spec.ts will verify icon semantics, selected
language, menu expansion and restoration. Run these before implementation to
observe missing behavior. Then modify PlayerControls.tsx, Player.tsx,
useHoldSeek.ts, useVideoPlayback.ts and features-player-states.css.

Status: complete — implementation, independent review and automated verification finished.
No commit or deployment requested. Physical TV acceptance remains open under
backlog item 12.

The first regression run failed three changed cases on the original controls.
Implemented the captions control and consolidated media-key seeking in useHoldSeek;
removed player-only mute state/wiring. Existing play/pause behavior is preserved.
Focused follow-up exposed unsupported Playwright MediaFastForward key syntax;
native-format key events cover the actual host input instead. One existing
short-video timeline case failed once with focus on rewind and passed isolated;
the test now waits for the paused UI before navigating rather than racing the
media pause event against React. Full-suite results will be recorded below.

Early checks: `npm run check:types`, `npm run lint`, `npm run check:format` and
`npm test` exited 0 (247 tests). New native-media test passes repeat suppression,
direction reversal, release, phone taps, focus/suspend cancellation, duration
bounds and hidden-chrome wake. Subtitle test passes icon naming, language state,
menu expansion, modal input protection and focus restoration.

Ruling: preserve the existing checkout and unrelated Vidy edits; this is a
focused user-authorized refinement. Record task status here and in backlog item
12 rather than adding a competing open-work checklist.


Independent review found media-key release could commit NaN before metadata.
Regression test reproduced two browser exceptions (forward and rewind), then
Player.seekTo was guarded with Number.isFinite(video.duration). No other review
findings. Final focused checks cover this fix as well as the approved behavior.

## Verification record

- `npm run check`: type/lint/format/build passed; 247 unit and 177 browser
  tests passed. Direct stage exited 1: the native playback case expected the
  removed Unmute button; first-run pairing and phone-following failed during
  trace teardown with ENOENT because an overlapping Playwright invocation
  removed shared test artifacts. Updated the playback integration assertion to
  check the video's muted property while retaining the phone pressed-state
  assertion. Rerun Direct separately; no product changes for artifact failures.
- After the metadata guard, `npx playwright test tests/browser/cleaner-viewing.spec.ts tests/browser/stream-subtitles.spec.ts`
  exited 0: all 8 passed.
- After the metadata guard, `npm run check:types && npm run lint && npm run check:format && npm test && npm run build`
  exited 0: 247 unit tests passed and production build succeeded (existing
  chunk-size warning).
- After updating tests/direct/phone.spec.ts, `npx eslint tests/direct/phone.spec.ts --max-warnings 0`
  and `npx prettier --check tests/direct/phone.spec.ts` exited 0.
- `git diff --check` exited 0.

- `npm run test:direct` rerun alone exited 0: all 58 passed, including the
  updated native playback/mute integration case and both artifact-failure cases.
- `npm run test:native` exited 0: 1003 Direct HTTP integration checks and
  37 native policy/bounds checks passed.

Physical TV acceptance remains open. No TV package installed or launched.
Final diff review: player mute removed without changing phone/device volume
controls; transparent captions icon keeps focus and accessible state; all seek
inputs share controlled hold preview, with finite-duration guard on commit.
No outstanding code-review findings.


## Follow-up: Next episode and quiet footer

User requested implementation on 2026-11-13. Complete. Keep the elapsed and
total timeline labels; remove the extra remaining-time footer. Add a compact,
transparent SkipForward + “Next episode” control on the footer right, only when
`episode` and the existing `next` target exist. Reuse `onNext`, with its existing
source/resume/progress handling. Give this control `player-next-episode` so the
finished-playback dialog retains its separate `player-next` focus id.

Add a browser regression that reaches the action from the timeline with Down,
launches episodes 2 and 3 using Enter, and hides it at the final episode. Existing
movie-player coverage must confirm no Next episode action. Run the regression
before changes, then player/subtitle/recovery browser suites, static checks,
unit tests and production build. No TV deployment or device sign-off implied.

Follow-up verification:

- `npx playwright test tests/browser/review-fixes.spec.ts -g 'remote-accessible Next'`
  initially exited 1: expected Next episode action was missing (regression red).
- `npx playwright test tests/browser/cleaner-viewing.spec.ts tests/browser/stream-subtitles.spec.ts tests/browser/review-fixes.spec.ts`
  exited 0: all 14 passed, including remote Down from timeline and Enter to
  launch episodes 2 and 3, no Next at the final episode or in a movie, existing
  end-of-playback cancellation, subtitles and seek behavior.
- `npm run check:types && npm run lint && npm run check:format && npm test && npm run build`
  exited 0: all checks passed; 247 unit tests passed. Production build retains
  the existing large-chunk warning.
- `git diff --check` exited 0.

The prior refinement design's remaining-time recommendation is amended by this
explicit user request: the footer readout is removed. Historical design is
retained. No provider logic, autoplay behavior or deployment changed; physical
TV validation still requires explicit user sign-off.
