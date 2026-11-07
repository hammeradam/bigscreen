# TV design iteration — 2026-11-05

## Intent and approach

The user requested autonomous ui-ux-pro-max design iteration. Preserve React,
the proportional 1920 × 1080 TV canvas, local state and remote navigation.
Improve readability at viewing distance, hierarchy, focus and selected states.
No new dependencies or changes to playback/provider behavior.

Considered a new visual identity, a density-heavy catalog redesign, and refinement
of the existing cinema direction. Chosen by the agent: refine the existing dark
navy/gold identity because artwork and remote focus are already central to it.
User authorization covers iterative design work; routine design decisions are
made in this session without intermediate approval gates.

## Implementation and verification approach

Open work remains only in [the backlog](../backlog.md), under the design iteration entry. Inspect home,
details, browse, search, setup and settings through deterministic browser fixtures.
Update shared tokens and existing feature styles at their source. Add behavior
checks only for meaningful semantic/interaction changes. Run browser navigation
regressions, type checks, lint, unit tests, production build and scoped formatting.
Inspect screenshots at 1080p and smaller/wider browser canvases, plus larger-text
and reduced-motion states. Record actual results below when available.

## Evidence and decisions

- Initial inspection: workspace has pre-existing release tooling/native changes;
  these remain outside this design pass.
- ui-ux-pro-max UX search confirmed visible focus and unobscured controls as
  relevant guidance. An initial broad TV search returned unrelated AI-streaming
  guidance; it was rejected and narrowed to keyboard focus.
- Stack search for reduced motion found no match; retry found React 19-specific
  testing guidance. The project is React 18, so no React 19 recommendation is used.
- Physical TV, providers and phone hardware have not been checked in this pass.

### First iteration: discovery and controls

Baseline screenshots captured with the browser fixture (one passing audit test).
The actual TMDB poster loaded at 500 px; screenshots include real artwork.
Two new regression checks failed as expected: immediate header focus contrast
was 1.03:1, and focusing a settings row shifted its label 12 px. The former is
caused by changing text color immediately while the background transitions; the
latter by adding padding only on focus. Fix at shared style sources, retain
immediate remote feedback and preserve the existing focus-ring clearance.

First-pass evidence: `npx playwright test tests/browser/ui-refinement.spec.ts
--workers=1` passed all 6 checks. The app and scrolling suites plus screenshot
audit passed 19/19. Screenshots inspected: home, details, settings and search.

### Second iteration: larger text and layout stress

The larger-text regression initially failed: a settings explanation remained
18 px after activation. Per-selector overrides missed captions and were defeated
by feature-specific selectors. Move the preference to inherited type tokens;
this covers settings explanations, provider notes and search guidance uniformly.
Keep the 80 px hero heading and proportional scaling unchanged.

Larger-text regression passed after token changes. The temporary visual audit
passed at 1920×1080, 1280×720 and 1280×800 (3/3). Inspected browse, series, larger
settings/search, a three-line title, welcome and connection setup screenshots.
The long-title shot is a DOM-only typography stress case, not a catalog fixture.

### Third iteration: incomplete artwork and season selection

The no-backdrop series screenshot reserved a large empty hero region and pushed
episode captions below the first screen. Let that hero size to its content and
suppress an empty credits container. Expose season selection through pressed
state, consistent with genre and sort controls. Regression checks reproduced
the missing season state before implementation.

A concurrent phone-protocol task temporarily prevented the default test server
from building (first optional-number errors, later ES2022 `.at` usage in its
tests). A temporary dev-only Playwright config allowed TV design checks to run
without modifying those files. Remove temporary audit/config files before handoff
and rerun the standard production-backed verification once available.

Third-pass focused checks passed 9/9. A subsequent read-only code review found
no Critical, Important or Minor issues in the UI diff.

### Verification follow-up

Two broad-suite attempts were stopped, not counted as passes: concurrent runs
first collided on trace files (`ENOENT`), then the reused development server
was shut down (`ERR_CONNECTION_REFUSED`). Final verification uses owned ports
5273/4273 and `artifacts/design-browser-isolated`; the temporary app-test copy
only substitutes the hard-coded production URL, leaving assertions unchanged.

The isolated run exposed an existing race in the catalog measurement harness:
`loadPages(1)` could see zero cards while the first page was pending, wait for
the More button, and then load page two before the 20-card measurement. The
observed assertion was expected 20, received 40. Await the first 20 cards before
starting the measurement loop. This changes the test harness only. Verification
of that adjustment is pending until the broad run finishes.

System reduced-motion inspection used Playwright with `reducedMotion: 'reduce'`
on the isolated development server: passed, button transition duration `0s`,
scroll container behavior `auto`. No physical device was involved.

Static/build checks so far (all exit 0): `npm run check:types`, `npm run lint`,
`npm run check:format`, `npm test` (31 files, 160 tests), `npm run build`, and
`npm run build:phone`. Final broad-suite results are recorded below when known.

The Direct run also exposed a readiness race in its mock-phone helper: two
provider gesture tests dispatched raw pointer events immediately after `goto`,
before the mocked connection became usable. Production rejects commands before
connection, so no seek/click was sent. Await “Connected to your TV” in the helper
before returning; pointer dispatch bypasses Playwright's usual enabled-control
auto-wait. This is another test-only change, with rerun results recorded below.

The first readiness edit also matched the stored-session helper. That helper
intentionally supports a sleeping/disconnected TV, so the full rerun correctly
rejected the new connection assertion there. Removed it from that helper; the
readiness assertion remains only in `openMockPhone`. No product code changed.

## Verification results

- `npx playwright test --config tests/design.playwright.local.ts --workers=1`:
  123 passed, 1 catalog-harness race failed. Every UI, playback, setup, restore
  and navigation assertion passed.
- `npx playwright test --config tests/design.playwright.local.ts
  tests/browser/catalog-limits.spec.ts --workers=1 --output
  artifacts/design-catalog-verified`: 2/2 passed after the initial-page wait.
  All 124 browser cases are therefore covered by passing results. No product
  code changed between those runs.
- `npm run test:native`: exit 0; 673 direct HTTP integration checks and
  29 native policy/bounds checks passed. This is a local test host, not a TV.
- Temporary config, audit and relocated-production-URL test files were removed.
  Standard `npm run test:browser` remains the normal verification command.
- UI screenshots are in `artifacts/design/`; layouts inspected at 1920×1080,
  1280×720 and 1280×800, with 4K focus/canvas checks in the browser suite.

- `npx playwright test --config playwright.direct.config.ts --output
  artifacts/design-direct-final`: exit 0, **39/39 passed**, including both provider
  gestures and the deliberately disconnected stored-session case.
- Final `npm run check:types`, `npm run lint`, and `npm run check:format`:
  all exit 0 after cleanup and the two test-readiness fixes.
- `git diff --check`: exit 0, no whitespace errors.

## Completion and physical acceptance

Implementation closed on 2026-11-05 after three design passes and test-harness
follow-up. The result preserves the original navigation and playback behavior,
adds a clearer discovery hierarchy and consistent primary actions, increases
supporting text, removes focus contrast/layout glitches, applies larger text to
all supporting type, and brings missing-artwork series episodes forward.

The implementation item has moved out of the open backlog. Its remaining
physical-TV acceptance is tracked only in the backlog’s physical-interface acceptance entry. No TV installation,
physical-device check or external-provider acceptance was performed or marked
passed by this work. No dependencies were added, and unrelated concurrent
release/phone changes were preserved.

## Continuous TV pass 2 — 2026-11-05

The user requested ongoing alternation after the mobile pass. Active work stays
in the backlog’s continuous-design entry. This pass refines empty collections, search/no-results,
error presentation and contextual loading feedback. Preserve IDs, actions,
focus/navigation behavior and the proportional canvas. Verify the resulting
states through browser fixtures and relevant existing navigation tests.

TV pass 2 screenshots exposed a focus-obscuring recovery banner: it was fixed
over the bottom keyboard row. A new regression failed with search content ending
at y=1080 while the banner started at y=940. Move recovery into the app's flex
flow, keep it below modal scrims, and allow the keyboard to scroll within its
remaining height with padding for focus rings. Existing IDs/actions are retained.
Also corrected inherited empty-state action text color and tail-icon spacing.

TV pass 2 verification complete:

- `node artifacts/tv-design-pass2/audit.mjs`: exit 0. Inspected library/search/
  no-results at 1080p and 4K plus loading/error; the updated error screenshot
  confirms the focused keyboard row is above the recovery footer.
- `npx playwright test --config artifacts/tv-design-pass2/playwright.config.ts
  tests/browser/ui-refinement.spec.ts tests/browser/remember-place.spec.ts
  tests/browser/viewing-flows.spec.ts --workers=1`: 24/24 passed, including the
  new recovery-space regression that was observed failing before the fix.
- `npm run build` and `npm run check:types`: exit 0.
- Read-only TV state review found no blocking issues. No physical TV claim.

Switching back to mobile for catalog-detail hierarchy and artwork resilience.

## Continuous TV pass 3: playback controls

After mobile artwork/detail verification, inspect native playback focus contrast
on dark frames, toggle semantics and timeline readability. Preserve all media
commands, idle-control behavior and return navigation. The seek button background
selector is more specific than the generic focus surface, which may pair dark
focus text with a dark video scrim. Add a rendered contrast regression first.

The rendered seek-control regression failed at 1.19:1 contrast over a dark frame.
Confirmed selector specificity kept its background dark while generic focus text
turned dark. Add an explicit player seek focus surface, strengthen unfocused
control scrims, give the center play control the established gold treatment,
use tabular timeline digits, and expose subtitles/mute pressed states.

TV pass 3 verification:

- `npx playwright test --config artifacts/tv-design-pass2/playwright.config.ts
  tests/browser/cleaner-viewing.spec.ts tests/browser/app.spec.ts --workers=1
  --grep-invert 'home renders cleanly'`: 15/15 passed. The dark-frame seek contrast
  regression was observed failing at 1.19:1 before the correction. Mute pressed
  state, idle chrome, native playback, source dialogs, 1080p/4K canvas and Back
  behavior passed. The production-home-only case was excluded because it uses
  a hard-coded unrelated preview port; this pass changes player UI only.
- Inspected `artifacts/tv-design-pass3/native-controls.png` from the real local
  video fixture. No provider or hardware acceptance is implied.

Switching back to mobile connection recovery.

## Continuous TV pass 4: source-form feedback

After mobile connection recovery, improve the native-source form's field error
association and focus. The current form reports URL validation in one generic
message below both fields and also raises a global error banner. Keep the same
HTTPS validation and storage behavior; show validation next to its field, focus
that field, expose invalid/description semantics, and retain storage-error
reporting. Verify invalid video, invalid subtitles and cancellation/save races.

TV pass 4 verification:

- The new field-validation regression was observed failing before implementation.
- `npx playwright test --config artifacts/tv-design-pass2/playwright.config.ts
  tests/browser/app.spec.ts tests/browser/review-fixes.spec.ts --workers=1
  --grep-invert 'home renders cleanly'`: 18/18 passed, including invalid video/
  subtitle field focus, aria association, no duplicate validation banner, source
  save cancellation and player-return races.
- `node artifacts/tv-design-pass2/audit.mjs source`: exit 0, field errors and
  modal bounds passed at 1080p/4K; screenshots inspected.
- `npm run check:types`, `npm run lint`, `npm run check:format`, and
  `npm run build`: exit 0. Read-only form/recovery/artwork review found no issues.

Ruling: keep URL fields editable while saving, as before. A provisional readOnly
state was removed because the live-phone controller excludes readonly fields;
a temporary save could otherwise remove/re-add fields and clear the phone draft.
Busy buttons already prevent a second save. This avoids changing the phone field
contract as a side effect of a visual pass. Final focused rerun follows.

Final TV pass 4 focused rerun after retaining editable phone fields:
`npx playwright test --config artifacts/tv-design-pass2/playwright.config.ts
tests/browser/app.spec.ts tests/browser/review-fixes.spec.ts --workers=1 --grep
'source validation points|Back while saving a source'`: 2/2 passed.
Switching to mobile playback-control priority.

## Continuous TV pass 5: card feedback

Following mobile playback-priority verification, improve card metadata semantics
and unknown-duration resume copy. The current progress card shows “0 min left”
when duration is zero, although the progress entry is still unfinished. Catalog
cards also name the title but do not expose visible year/type or saved state as
an accessible description. Preserve names, actions and layout while making that
feedback truthful and available. Add rendered regressions before changing code.

TV pass 5 verification complete:

- Both new rendered regressions were observed failing before implementation:
  unknown duration displayed “0 min left”; saved cards had no accessible description.
- `npx playwright test --config artifacts/tv-design-pass2/playwright.config.ts
  tests/browser/continue-watching.spec.ts tests/browser/library-commands.spec.ts
  tests/browser/viewing-flows.spec.ts --workers=1`: 11/11 passed.
- `node artifacts/tv-design-pass2/audit.mjs cards`: exit 0; inspected unknown
  duration copy and absence of an invented progress bar.
- `npm run check:types`, `npm run build`, `npm run lint`, and
  `npm run check:format`: exit 0.

Further passes continue in the [2026-11-06 record](2026-11-06-design-continuation.md).
