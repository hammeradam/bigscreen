# CineSphere couch remote pass

## Progress

- [x] Audit the 1920 × 1080 fixture journeys on `e3ccbe2`. Nine existing journey
  checks passed. The new playback-return check reproduced the lost episode
  focus after Escape. The fixture captured matching baseline screens.
- [x] Implement the series shortcut, playback return and recovery refinements.
  The four focused Chromium cases passed using arrows, Enter and Escape. The
  additional resume-cancel regression exposed a history pop, which the app now
  treats as closing the prompt.
- [x] Verify keyboard journeys and record before/after evidence. The full check
  and final six targeted browser cases passed. Compared both matched screenshots
  at 1920 × 1080.
- [x] Review the scoped diff and whitespace before the local commit.

## Audit and priorities

The [TV interaction design](../../output/cinesphere/interaction-design.md)
establishes white focus, spatial navigation and return to the same card and
scroll position. The [November continuation](2026-11-06-design-continuation.md)
establishes readable episode state, one primary action and a recovery hierarchy.
The `ui-ux-pro-max` UX search reinforced visible, unobscured focus and a clear
next action when a request fails.

| Screen | Observed friction | First pass | Verification |
| --- | --- | --- | --- |
| Series Details | Initial focus is Back. Reaching the first episode takes three Downs through Play and Mark aired episodes watched in the fixture. The season selector is easy to miss. | Add a stable Browse episodes entry point beside Play. Jump to the episode row for one season, the selected season for multiple seasons, or the retry when episodes fail. Retain the current Play/Continue action. | Open from browse with Enter, choose an episode with the D-pad, and measure presses from Details entry. Verify loading, multiple seasons, empty and retry paths. |
| Details and Home after playback | Back from playback discards the active card and scroll. In the baseline, Episode 8 remains present but is no longer focused and the show resets visually. | Remember the launching control and scroll offsets across playback and dialogs. | Launch Episode 8 from a horizontally scrolled row and return from the playback error. Check both scroll axes and the subsequent Back to the title in Browse. |
| Playback interruption | The dialog identifies the series but leaves out the episode. The left-aligned text gives the failed title the same weight as the technical reason. | Group title and episode context, give the recovery explanation room to wrap, and retain Retry as the focused primary action. | Compare matched failure screenshots and verify the recovery buttons and Escape by remote. |

## Measured remote steps

From the same one-season Details fixture at 1920 × 1080, the first episode went
from **3 presses** (Down to Play, Down to season management, Down to Episode 1)
to **1 press** (OK on Browse episodes). Play is one Left away when available.
The shortcut focuses the selected season while a list loads or is empty and
goes directly to Retry episodes when the selected list fails. After a retry, the
selected season remains focused.

Pressing Escape from the playback error returns to Episode 8 with the exact
vertical and horizontal scroll offsets. The baseline returned to the Details
header. Escape from the native resume prompt now closes that prompt in place
and restores Play or Resume while keeping the saved position.

## Other paths checked

First-run setup focuses Get started, Escape backs out of token entry and failed
validation retains the token. Home has a focused refresh action when the catalog
is empty. Reconnecting clears the offline notice. Search restores the selected
result, query and scroll after Details. Playback setup can be cancelled, and
native movie resume seeks to the fixture's saved position. Buffering and native
errors keep controls available, with Retry receiving focus at failure. These
existing routes set the regression baseline for this pass.

The Direct host suite also exercised phone pairing, text entry, D-pad and
touchpad controls in Chromium, including narrow phone viewports. The browser
fixtures do not establish physical TV or live provider acceptance.

## Verification

- `npm ci` exited 0. Baseline `npm test` exited 0 with 349 tests.
- Baseline audit on `e3ccbe2` used the instrumented episode fixture and the
  existing journey tests. This run exited 1 for the expected Episode 8 focus
  failure, with 9 other tests passing.

  ```sh
  PLAYWRIGHT_REUSE_SERVER=1 COUCH_BASELINE=1 npm run test:browser -- --grep 'episode selection and playback failure|first run guides connection|setup supports Back|an empty home catalog|rejected credentials|Back restores typed search|native details resume directly|playback setup cancels safely|arrows wake without navigation' --workers=1
  ```

- `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- --grep 'series shortcut reaches' --workers=1`
  exited 1 on the missing shortcut before implementation.
- `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- --grep 'native details resume directly' --workers=1`
  exited 1 on Escape leaving Details before the resume fix.
- Full pipeline exited 0 with 8 successful tasks, 349 unit tests, 264 TV
  browser tests, 62 Direct browser tests, 1,126 Direct HTTP integration checks
  and 37 native policy and bounds checks. TypeScript, lint, formatting and
  both bundles passed.

  ```sh
  PLAYWRIGHT_REUSE_SERVER=1 DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' npm run check
  ```

- Final targeted run exited 0 with 6 passing cases, including additional
  assertions for Play to the left of the episode shortcut, Retry reloading the
  video, Home scroll restoration, and resume Back.

  ```sh
  PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- --grep 'episode selection and playback failure|series shortcut reaches|Continue Watching uses the native source|native details resume directly|Back restores typed search|selected season survives' --workers=1
  ```

- `npm run check:types && npm run lint && npm run check:format && git diff --check`
  exited 0 after the final test assertions. In the 1080p shared preview,
  Enter opened token setup and Escape returned focus to Get started.
- Before and after PNGs are in this worktree's `artifacts/couch-remote/`.
  The two pairs show Series Details and Episode 8 playback recovery in the
  same fixture with image requests stubbed to show fallback artwork.

Physical TV and live provider acceptance are open under backlog item 7 and
the provider-specific entries. Backlog item 8 tracks restoring the previous
route, focus and scroll when the Direct host reloads the WebView on return
from a full-screen provider.
