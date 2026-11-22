# Skip intro implementation plan

Approved by the user's “implement” instruction, 2026-11-13.

Goal: show a manual Skip intro action only within validated episode intro ranges,
using public TheIntroDB v4 data. No automatic skipping, guesses, extra credentials,
new dependencies, provider capture changes or TV deployment.

Design: public GET https://api.theintrodb.org/v4/media with tmdb_id, season,
episode, duration_ms, mapping=official and details=true. Metadata loading and
lookup never block video. Bound requests to 5 seconds; no retries, focus/refetch
polling or persisted cache. Cache per episode and duration for the session.
Reject malformed ranges, out-of-video ends, identity mismatches and known release
durations differing by over 30 seconds. Null starts mean zero; null intro ends
are unusable. Multiple valid ranges supported; no range means no button.

A compact SkipForward + Skip intro button has a stable lower-right anchor above
the timeline, whether chrome is shown or hidden. It stays visible through idle hide, does
not steal focus on appearance, holds chrome open while focused, and restores
focus on disappearance. Pressing seeks once to the known end, preserves paused
state, and reveals normal controls. No action behind dialogs or buffering/errors.

Open work is tracked solely under docs/backlog.md item 12. Execution inline;
preserve the existing uncommitted player and unrelated Vidy edits.

Execution status: complete — implementation, independent review and automated verification finished.

Files and checks:
- src/lib/introSegments.ts: bounded API lookup and validation. tests/intro-segments.test.ts
  covers millisecond conversion, invalid/bounded ranges, identity/release mismatch,
  multiple ranges, cancellation, timeout and failure fallback.
- src/features/playback/useIntroSegments.ts: session React Query cache and episode-only
  lookup after finite duration. Cancellation/stale results cannot cross episode keys.
- src/features/playback/SkipIntroButton.tsx, Player.tsx, usePlayerChrome.ts and
  src/styles/features-player-states.css: contextual action, focus and guarded seek.
- tests/browser/skip-intro.spec.ts: real player with routed API; appears only in
  range, remote activation, idle visibility/focus restoration, delayed/missing data,
  failure and changing episode. Existing player/next/subtitle suites stay green.
- tests/browser/fixtures.ts and tests/direct/phone.spec.ts: route this optional
  external API so unrelated tests never depend on live community data.
- Verify unit suite, static checks, production build, focused browser suites,
  native/Direct integration as appropriate; record exact commands and results.

Evidence: live public metadata GET for TMDB 100088 S1E1 returned HTTP 200,
intro 200.148–270.831s and group duration 4847s. Origin request for
http://127.0.0.1:9376 returned Access-Control-Allow-Origin for that origin.
This is API reachability only, not real stream alignment or physical TV acceptance.
API references: https://theintrodb.github.io/theintrodb-npm/functions.html and
https://theintrodb.github.io/theintrodb-npm/getting-started.html.


Progress: six new unit tests and four initial browser tests passed. Type checking
passed; query lint flagged the full episode object captured by queryFn, resolved
by using primitive identity values shared with queryKey. Optional intro API is
stubbed centrally in browser/fixtures.ts, which Direct tests already share.
No additional Direct-only fixture modification is needed.

Independent review confirmed the pointer-position issue: parent pointer movement
reveals chrome, so changing the button bottom offset could move it away before
click. Added a pointer-position regression; it failed on the moving layout.
Changed the anchor to a stable 8rem from the bottom and removed the dynamic
position prop. No other code-review finding.

First npm run check: type/lint/format/build and all 253 unit tests passed;
182 of 183 browser tests passed. The existing settings-provider focus case
failed after clicking Native player; investigate/rerun with final focused tests.
The Direct/native stages were not reached by that command.

Final focused verification:
- `npm test -- tests/intro-segments.test.ts` initially exited 1 (new module
  absent), then exited 0 with six tests after implementation.
- Pointer regression failed with y=966 becoming y=822 when chrome appeared;
  stable positioning fixed it.
- `npx playwright test tests/browser/skip-intro.spec.ts tests/browser/cleaner-viewing.spec.ts tests/browser/stream-subtitles.spec.ts tests/browser/review-fixes.spec.ts tests/browser/ui-refinement.spec.ts`
  exited 0: 33 passed, including the settings-provider focus case from the full
  run and five Skip intro cases. No settings product/test changes were needed.
- `npm run check:types && npm run lint && npm run check:format && npm test && npm run build`
  exited 0: 253 unit tests, all static checks and build passed (existing
  large-chunk warning).
- `git diff --check` exited 0.
- Visual QA: inspected artifacts/skip-intro-controls.png at 1920×1080;
  action sits above the timeline without covering footer Next episode.

`npm run test:direct` exited 0: 58 passed. `npm run test:native` exited 0:
1003 Direct HTTP integration and 37 native policy/bounds checks passed.
Final `git diff --check` exited 0. Independent review finding resolved.

Live episode-to-stream timing, real remote
navigation and TV behavior remain pending user sign-off. No package installation
or launch performed.
