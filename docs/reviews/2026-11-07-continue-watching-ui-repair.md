# Continue Watching and followed-show UI repair — 2026-11-07

Status: implementation and automated verification complete.

User requested ui-ux-pro-max repairs to the Continue Watching dialog and
management of “Pick up where you left off,” confirmed crowded buttons and mixed
playback/removal actions, then added followed-show layout repair and removal of
the reminder-service setup section from the UI.

## Changes

- Resume dialog: separate heading, title, episode context and saved position;
  spaced vertical actions with one primary Continue button. Saved times use the
  existing clock formatter, including hours.
- Shelf management: explanatory text, grouped per-title actions, playback cards
  disabled during editing, focus moved to Remove on entry and back to a playback
  card on Done. Entering management reveals the heading and Done button rather
  than scrolling them behind the header. Removal, watched status and Undo remain.
- Followed shows: following/reminder controls occupy their own full row with
  episode status underneath. Unfollowed shows keep the compact Follow action so
  episode cards remain visible on the first screen without backdrop artwork.
- Removed reminder-service connection, address entry and disconnection UI.
  Following, the per-show reminder toggle and the existing episode inbox remain;
  server/native service implementation is unchanged.

Used ui-ux-pro-max's `keyboard focus modal` UX search and React focus-restoration
guidance: visible focus, unobscured controls and predictable focus return. The
existing theme tokens and Lucide icons are retained.

## Verification

- Three new regressions failed before the fixes: dialog saved-time display,
  Manage focus, and followed-show status placement.
- A fourth assertion reproduced the Manage heading scrolling offscreen and
  passed after revealing the shelf on entry.
- `npx playwright test tests/browser/continue-watching.spec.ts tests/browser/show-tracking.spec.ts`
  exited 0: 11 passed after the initial fixes.
- `npx playwright test tests/browser/continue-watching.spec.ts tests/browser/show-tracking.spec.ts tests/browser/ui-refinement.spec.ts`
  exited 0: 25 passed after the scrolling and no-backdrop layout repairs.
- Screenshot QA: resume dialog, shelf management and followed-show layout.
- An intermediate full run caught the no-backdrop first-screen regression,
  subsequently repaired. An overlapping targeted Playwright run also removed
  another run's trace output; final verification runs sequentially to avoid
  sharing its results directory.
- Final `npm run check` exited 0: type checks, lint, formatting and production/
  phone builds passed; 218 unit tests, 146 browser tests, 58 Direct-host tests,
  870 HTTP integration checks and 29 native policy/bounds checks passed.
- `git diff --check` exited 0.

Physical TV, phone and provider acceptance has not been performed or marked
passed. No TV installation was requested.

## Icon refinement — 2026-11-07

User requested icon-only Follow/Unfollow and Reminders controls. No installed
skill named “design export” was found; used the installed design skill's SVG
guidance and ui-ux-pro-max's icon accessibility guidance instead.

Uses the existing Lucide family: outline/filled Heart for following, Bell and
BellOff for reminder state. Buttons retain action/state labels, expose pressed
state, and show explanatory text on keyboard/remote focus or pointer hover.
Square controls retain the existing TV control height and focus treatment.

The new browser regression reproduced missing pressed state before
implementation. `npm run check:types`, `npm run lint`, `npm run check:format`,
`npm test` (218 tests) and `npm run build` all exited 0.
The first browser run returned 141 passed and six trace-cleanup `ENOENT`
failures (no assertion failures). Rerunning with an isolated output directory:
`npm run test:browser -- --output=/tmp/bigscreen-icons-isolated-results`.
The isolated run exited 0: all 147 browser tests passed. Screenshot QA confirmed
icon states and readable focus labels. `git diff --check` exited 0. Native and
Direct-host suites were not rerun for this icon-only change; physical acceptance
remains pending.

## Same-row alignment correction — 2026-11-07

User supplied a screenshot and clarified that show icon buttons belong in the
same row as Play and My List, with no popovers. This supersedes the separate
following-control row and focus/hover text described above.

Removed the wrapping section and divider. All actions are direct flex-row
children, use consistent spacing and share a three-rem minimum height; the
heart and bell buttons are square. Episode status remains a full-width text
row underneath. Removed tooltip markup and styles; accessible action names,
pressed states and existing focus rings remain.

Updated regressions reproduced both issues before the repair. Focused command
`npx playwright test tests/browser/show-tracking.spec.ts tests/browser/ui-refinement.spec.ts --output=/tmp/bigscreen-icon-align-green`
exited 0: 19 passed. Screenshot QA confirmed the common row and no popovers.
Final verification passed, including 1080p/4K alignment with larger text:
`npm run check:types`, `npm run lint`, `npm run check:format`, `npm test`
(218 tests), `npm run build`, and
`npm run test:browser -- --output=/tmp/bigscreen-icon-align-final` (148 tests)
all exited 0. `git diff --check` exited 0. Physical TV acceptance remains
pending; no device installation or acceptance check was performed.

## Glyph centering and toggle focus — 2026-11-07

User's follow-up screenshot exposed left-shifted glyphs within aligned button
boxes. Earlier tests measured only the button boxes. The shared playback style
`.button > svg` applies a right margin intended for icon-and-text controls.
An explicit, more specific zero-margin rule now centers the show glyphs.
New assertions reproduced the offset before the fix at both 1080p and 4K,
then passed afterward. Updated screenshots were visually inspected.

User also requested retaining focus on the clicked control. Follow/Unfollow and
Reminders now use aria-disabled with guarded click handlers during writes, so
the button remains focusable while repeated activations are ignored. No focus
is forcibly moved when a write finishes. A browser regression holds the real
storage write, verifies focus while pending, releases it, then verifies focus
after Follow, Reminders off and Unfollow complete.

Final commands all exited 0: `npm run check:types`, `npm run lint`,
`npm run check:format`, `npm test` (218 tests), `npm run build`, and
`npx playwright test tests/browser/show-tracking.spec.ts tests/browser/ui-refinement.spec.ts --output=/tmp/bigscreen-show-focus-final`
(21 tests). `git diff --check` exited 0. Physical acceptance remains pending.
