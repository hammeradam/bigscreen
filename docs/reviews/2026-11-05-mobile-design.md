# Mobile companion design — 2026-11-05

## Direction and execution

User requested ui-ux-pro-max improvements to the existing mobile companion.
Refine the current dark navy/gold identity in React 18, without dependencies,
protocol changes or changes to gesture/command behavior. Use the existing Lucide
icon family. Preserve concurrent volume/power work in App and phone styles.

A full rebrand and a new navigation model would add unnecessary change to a
remote people already use. Chosen direction: compact branded header, clear
connection strip, grouped remote controls, deliberate primary/secondary actions,
stronger typography, safe-area gutters and resilient catalog/text layouts.
Keep the existing Buttons/Touchpad and Remote/Browse choices. Do not add the
larger/one-handed modes previously declined in the backlog.

The single open-work entry is in [the backlog](../backlog.md). Inspect pairing,
connected remote, provider touchpad, playback, text entry and browsing before and
after changes. Verify mobile portrait and landscape, 200% text, overflow, control
sizes, focus and reduced motion. Run appropriate existing integration tests and
static/build checks, recording commands and results here.

## Evidence

- ui-ux-pro-max `mobile touch target spacing` UX search returned relevant mobile
  spacing/touch guidance. This is mobile web: use CSS pixel targets with at least
  44–48 px practical touch areas, rather than treating native pt/dp as CSS units.
- Physical phone/TV checks are unverified. Browser emulation is not hardware acceptance.

## Continuous iteration scope

The user extended the task to continuously alternate mobile and TV design passes
until asked to stop. The active work remains in the single backlog entry. Each
completed pass gets its own evidence; physical acceptance stays separate.

### Mobile pass 1

Implemented a compact brand/status header, native privacy disclosure (expanded
before pairing), grouped remote controls, SVG direction icons, clearer pairing,
playback icons, selected navigation states, and separated secondary device/text
actions. Existing volume/power rendering and command handlers were retained.
The first screenshots were inspected for remote, pairing, playback, text entry,
provider, browse and details. Follow-up adjusts placeholder/boundary contrast
and lets action grids reflow with enlarged text.

### Mobile pass 1 verification

- `node artifacts/mobile-design/audit.mjs verify`: exit 0. Captured and inspected
  pairing, remote, playback, text entry, provider, browse and details. Ten viewport
  and text-scale combinations passed no horizontal overflow, enabled targets
  at least 44 CSS px and keyboard disclosure checks. Sizes: 320×568, 375×667,
  390×844, 844×390 and 768×1024 at 100%/200% root text. This is browser text
  enlargement, not a physical Dynamic Type check.
- `npm run build:phone`: exit 0, production companion generated.
- `npm run check:types`: initial failure came from the concurrent stream work's
  in-progress LinkState type; retry passed after its live-link type was completed.
- `npm run lint`: exit 0.
- `npm test`: exit 0, 32 files and 166 tests passed.
- `npm run build`: exit 0, TV production bundle generated with the shared types.
- `npm run check:format`: exit 1, only concurrent `src/phone/core/stream.ts`
  reported formatting. No design file was reported. Do not rewrite another
  in-progress component just to clear this check.
- Read-only mobile UI review: no Critical/Important findings. Applied the minor
  top-safe-area recommendation; all four gutters now use safe-area insets.

Direct integration verification is next, using an isolated local host while the
concurrent transport work owns port 9376. Physical acceptance remains pending.

- `npx playwright test --config artifacts/mobile-design/direct.config.ts --grep
  'real LAN server|phone controls native playback|TV forgets|phone can pair|phone
  switches|browse opens a movie|browse plays a show'`: 7 passed, 1 failed. All
  seven relevant pairing/playback/browse/control checks passed. The concurrently
  added push test expected `#text-controls` to have count 0 after leaving Search;
  TextEntry has always remained mounted with `hidden`, so that assertion is
  outside this design pass and is not counted as a pass. Its author is still
  implementing transport tests. The UI changes did not change its mount contract.

Mobile pass 1 implementation/layout checks complete. Switching to TV state
feedback next; mobile integration exceptions remain explicitly recorded above.

### Mobile pass 2: catalog details and artwork

Start the next pass after verified TV state-feedback improvements. The current
phone detail page centers a 220 px poster above the title and actions, pushing
casting far down a portrait screen. Use a compact poster/title composition and
consistent reserved artwork placeholders; keep titles and primary actions
readable, preserve existing cast/season behavior and image selectors. Verify
real/missing/failed artwork, narrow text reflow and existing browse integration.

Mobile pass 2 verified:

- `node artifacts/mobile-design/audit.mjs verify`: 10 layout/text-scale cases
  passed again after poster composition changes.
- `node artifacts/mobile-design/audit.mjs artwork`: exit 0, inspected a loaded
  real TMDB poster and a failed image fallback. List art stayed 54×81, detail art
  stayed 96×144, and the primary cast action stayed within 390×844. Metadata in
  this visual fixture is synthetic and is not a metadata correctness test.
- `npm run check:types`, `npm run lint`, `npm run check:format`, and
  `npm run build:phone`: exit 0. The earlier concurrent formatting issue cleared.

The shared Poster component reserves decorative image shape and replaces failed
images with a consistent Film icon. Browsing, details and now-playing retain
visible title labels and their existing command handlers.

- `npx playwright test --config artifacts/mobile-design/direct.config.ts --grep
  'real LAN server pairs|phone controls native playback|browse opens a movie|browse
  plays a show|phone switches'`: 5/5 passed. Switching back to TV playback controls.

### Mobile pass 3: connection recovery visibility

After the verified TV playback pass, move disconnected-session errors and the
existing Reconnect action near the connection status. They currently appear
after all disabled remote/playback controls, so the recovery action can be far
below the first screen. Preserve connected command-error placement and transient
notices to avoid shifting active controls for ordinary command feedback. Keep
all IDs, actions, token handling and connection behavior unchanged. Verify paused
and recovered mock sessions, action visibility, focus and the existing layout audit.

Mobile pass 3 verification:

- `node artifacts/mobile-design/audit.mjs recovery`: exit 0. At 390×844 and
  320×568 with 200% text, Reconnect is reachable above disabled controls (or
  scrolled into view with focus), there is exactly one error region, recovery
  restores enabled remote controls, and reduced motion removes transitions.
- `node artifacts/mobile-design/audit.mjs verify`: the ten baseline layout/
  text-scale cases passed again. Inspected the disconnected portrait screenshot.
- `npm run check:types`, `npm run lint`, `npm run check:format`, `npm run build`,
  and `npm run build:phone`: exit 0. No transport/session actions were changed.

Switching back to TV source-form validation feedback.

### Mobile pass 4: playback-control priority

The native-source TV feedback pass is verified. Promote the existing phone video
controls above the directional pad when playback is present, directly under the
current-TV summary. Keep the component mounted in one fixed position (hidden
when inactive), avoiding duplicate IDs or conditional remounts. Navigation and
volume/power remain available below. Verify play/pause reachability, gesture
behavior, no-playback layout and live host playback control.

The priority audit passed at 375×667 and 390×844: Pause is initially visible and
pause/seek/navigation commands are preserved. Also distinguish the video's mute
toggle from the native TV-volume mute control, and expose its pressed state.
Verify that state through the existing real-host native-playback test.

Mobile pass 4 verification complete:

- `node artifacts/mobile-design/audit.mjs priority`: 375×667 and 390×844 passed
  initially-visible Pause plus pause/seek/navigation command checks.
- `node artifacts/mobile-design/audit.mjs verify`: all ten viewport/text-scale
  cases passed after the static playback-component move. Inspected the 375 px
  playback screenshot; navigation remains below the video tools.
- Real-host mute-state regression was observed failing before adding pressed
  semantics and the distinct “Mute video audio” accessible label.
- `npm run build:phone`: exit 0.
- `npx playwright test --config artifacts/mobile-design/direct.config.ts --grep
  'phone controls native playback|phone switches'`: 2/2 passed, including mute
  state sync with the TV and buttons/touchpad behavior.
- `npm run check:types` and `npm run check:format`: exit 0.

Switching to TV card descriptions and unknown-duration feedback.

Further passes continue in the [2026-11-06 record](2026-11-06-design-continuation.md).
