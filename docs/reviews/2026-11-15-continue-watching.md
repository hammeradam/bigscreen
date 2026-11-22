# Continue Watching / Vidy startup progress — 2026-11-15

User reports home-screen Continue Watching starts Vidy native playback from the
beginning. Traced home selection, provider resume choice/URL, persisted target,
native capture return and `useVideoPlayback` initialization.

The real HLS fixture resumed correctly under its ordinary browser event order.
A controlled early `timeupdate` after HLS duration becomes finite, before
`loadedmetadata`, reproduced the restart: the update persisted zero and published
it into the same progress query used by the player's `initialProgress` prop.
Metadata initialization then read that overwritten entry. The regression failed
with currentTime 1.732392 instead of at least the saved 8 seconds.

The hook now ignores persistence samples until metadata initialization has
applied the saved position (or intentional Start over). The browser regression
covers home selection, Vidy's progress URL parameter, native recapture, actual
HLS playback and persisted progress after pause; a second case covers Start over.
Provider/bridge responses and early event timing are controlled fixtures. This
establishes a real code defect, but does not prove that the physical TV emitted
this event sequence during the reported incident.

## Verification

- `npx playwright test tests/browser/vidy-resume.spec.ts` before fix: exit 1,
  failed the saved-position assertion under early startup samples. The first
  ordinary-event-order characterization run had passed (exit 0).
- `npx playwright test tests/browser/vidy-resume.spec.ts tests/browser/playback-regressions.spec.ts tests/browser/vidy-handoff.spec.ts tests/browser/vidy-startup.spec.ts`:
  exit 0, 23 passed. Includes the two new Continue/Start over cases. The test
  web server also ran `npm run build`, successfully; existing Vite chunk-size
  and Node color-environment advisories remain.
- `npm test`: exit 0, 49 files / 272 tests passed.
- `npm run check:types`: exit 0.
- `npx eslint src/features/playback/useVideoPlayback.ts tests/browser/vidy-resume.spec.ts --max-warnings 0`:
  exit 0.
- `npx prettier --check src/features/playback/useVideoPlayback.ts tests/browser/vidy-resume.spec.ts`:
  exit 0.
- `git diff --check`: exit 0, including this record and backlog update.

`sdb devices` exited 0 and listed QE65S90FATXXH; forwarding port 19376 to 9376
exited 0. Read-only GETs with `X-CineSphere-TV: 1` to `/tv/build`,
`/tv/diagnostics`, `/tv/provider-progress` failed with connection reset/refused.
No live diagnostic payload was obtained, no installation or launch performed,
and no physical/provider check is claimed passed. Remaining physical acceptance
is tracked in backlog #26. Existing unrelated workspace changes are preserved.

## Review follow-up

Scoped independent review found no blocking issues. Its suggested assertion
that the early event actually fired was added, preventing the regression from
silently becoming an ordinary startup test. The immediate two-case rerun
reported ENOENT errors writing shared Playwright trace artifacts during context
close. Rerunning with an isolated output directory resolved the artifact error:
`npx playwright test tests/browser/vidy-resume.spec.ts --output /tmp/cinesphere-resume-review-final`
exited 0, both cases passed. Scoped ESLint/Prettier and `npm run check:types`
were rerun after the assertion and exited 0. No production changes followed
the 23-case and 272-unit passing runs.
