# CineSphere visual overhaul

Proposed 2026-12-06. This plan covers the TV app, the phone companion and
CineSphere's own UI around native and third-party playback. The design proposal
starts with the current dark navy and amber identity and makes artwork,
actions and remote focus easier to read. Phase 1 will settle the visual direction
with representative screens and real content.

## What the current app shows

The TV and phone already share an amber accent, but define their colors,
control sizes and feedback independently. TV focus can fill a control in white,
while amber also marks primary or selected controls in different contexts. A
selected option, a focused control and the primary action need to be recognizable
when all three are visible together. The TV styles and the phone styles are the
starting points for the token audit.
[TV tokens](../../../src/styles/tokens.css) · [TV controls](../../../src/styles/controls.css)
· [Phone styles](../../../src/phone/phone.css)

The shared TV modal wraps both simple choices and multi-step workflows.
The subtitles dialog, for example, contains tracks, search language, account
setup and results. The source form uses “Play / resume” whether the next action
is Play or Resume. The app already has inline power confirmation on phone and
local Undo for Continue Watching. Use those as patterns to refine.
[Modal](../../../src/components/UI.tsx) · [Subtitles](../../../src/features/playback/SubtitleMenu.tsx)
· [Source form](../../../src/features/playback/SourceDialog.tsx) · [TV power](../../../src/phone/components/DeviceControls.tsx)
· [Continue Watching](../../../src/features/library/ContinueWatching.tsx)

The December couch pass established an episode shortcut, a single local retry
for a shared season failure and return to the launching control and scroll
position within the running app. Use its recorded press counts and focus
behaviors as baselines. Direct provider return across a WebView reload is
tracked in backlog item 8 and needs its own verification.
[Couch pass](../../reviews/2026-12-05-couch-remote.md) · [Backlog](../../backlog.md)

## Overlay decisions

Use inline feedback for status and recovery scoped to one section. Use an
anchored popover for a small secondary choice with a visible trigger and enough
room for the list. Use a side or bottom panel for choices that need scrolling
or benefit from keeping the collection or video visible. Use a dialog for a
specific confirmation that requires a deliberate answer. Give multi-step setup
and complex forms a dedicated view with room for help and validation.

The table covers all nine shared TV modal call sites at the audited revision.
The Subtitles and Phone remote rows include the alternate states hosted by
those dialogs.

| Current TV dialog | Proposed surface | Behavior to preserve or verify |
| --- | --- | --- |
| Continue watching | Compact resume card anchored to the launching action where space allows. Use a short panel for unanchored entry and large text. | Show title, episode and saved time. Focus Resume, keep Start over explicit, and return to the launching item on Back. Preserve the saved position until the appropriate playback action occurs. |
| Leave CineSphere | Small confirmation on the TV. In browser preview use an unobtrusive inline hint only if it helps explain root Back. | Focus Keep browsing. Make Exit app explicit. Back dismisses safely and held Back cannot confirm the exit. |
| Phone remote | A dedicated Connect phone view for the QR code and remembered devices. Use a small approval dialog for the incoming request. | Keep device name and comparison code legible from the couch, show the trusted Wi-Fi and local-HTTP disclosure in context, and cover expiry, code refresh, simultaneous or stale requests, and Forget. Closing an approval must preserve the existing request policy. |
| Audio | Anchored single-choice list on the playback control. Use a bounded panel when it would clip, including long labels or larger text. | Open on the selected track. Selection preserves playback position and pause state. Back restores Audio, with a fallback to Play/Pause if Audio disappears. |
| Subtitles | Small track popover for Off and short lists. Use a bounded panel for many tracks, with a dedicated Find subtitles view for language, results and OpenSubtitles setup. | Keep the current track visible. Return from language, setup or results to the relevant control. Preserve episode context, Off, downloaded-track state, cancellation and search-result focus. |
| Playback interrupted | Recovery card within the player when playback truly stops. Show recoverable notices in context while playback is still usable. | Keep title, episode and saved-position context. Prioritize Retry playback and show Edit source or Open provider only when available. Resolve competing overlays to one active focus owner. |
| Playback finished | Up next card over the end frame. Use a simple completion view when there is no next episode. | Show next title, season/episode and any countdown. Keep Play next episode, Cancel autoplay, Play again and Back to details available as applicable. Preserve countdown and cancellation semantics. |
| Playback source | Dedicated contextual form within the playback flow. | Keep visible Video URL and optional Subtitle URL labels, format guidance, inline validation and phone text entry. Use Play or Resume for the actual action. Return safely with a draft when navigating within the form flow. |
| Set up playback | A short guided setup view for the first play. Surface the same provider choices directly in Settings. | Keep choice, explanation and confirmation readable. Distinguish Back one step from Cancel setup and retain the choice when moving between steps. |

[App dialogs](../../../src/App.tsx) · [Player states](../../../src/features/playback/PlayerModals.tsx)
· [Audio](../../../src/features/playback/AudioMenu.tsx) · [Subtitles](../../../src/features/playback/SubtitleMenu.tsx)
· [Phone pairing](../../../src/features/phone/PhonePairingDialog.tsx)
· [Source form](../../../src/features/playback/SourceDialog.tsx)
· [Playback setup](../../../src/features/playback/PlaybackSetup.tsx)

Apply the same approach to adjacent surfaces.

- **Catalog and library.** Keep active sort, genre and library filters visible.
  Test a compact Sort popover, with a panel for the full genre list at larger
  text sizes. Keep season selection inline beside Episodes. Trial a compact
  per-title menu for secondary watch/history actions, with visible Undo and an
  understandable fallback focus after a card disappears.
- **Feedback.** Use a local message and retry for a failed section or field.
  Reserve an app banner for connection problems affecting several surfaces.
  Deduplicate source-form and global errors. Keep loading, save success and
  short-lived notices non-blocking, with stable space where layout might jump.
- **Playback and native host.** Treat buffering, seek preview, volume, Skip
  intro and credits Next episode as lightweight player feedback or actions.
  Keep them separate from a real playback interruption. Review the native
  Loading video cover, banner and cursor alongside the web and captured stream
  UI. CineSphere can style its entry, handoff and return around provider pages.
- **Phone.** Keep pairing, Browse Details and Diagnostics as views. Keep the
  Scan TV code action and privacy disclosure beside the pairing form.
  Keep power confirmation inline, with Cancel initially focused and an easy
  return to the power control. Put connection and cast errors beside the action
  that can recover them. Let remote text entry remain adjacent to its Submit
  action and visible with the keyboard open.

For every overlay, specify the trigger, initial focus, focus boundary, close
actions and return target before implementation. Remote Back and keyboard
Escape close the innermost active surface first. Popovers close when focus is
deliberately moved away or a pointer clicks outside. Blocking dialogs contain
navigation and restore focus on close. Every design needs an in-bounds fallback
when the trigger moves, disappears or is near an edge. Test against the TV's
spatial navigation and WebView before choosing the underlying browser primitive.

## Visual system and action copy

Start with the existing palette as the first prototype. Map navy canvas
`#080e14`, panel `#101a25`, raised surface `#1a2735`, amber action
`#eac38b`, near-white focus `#f5f7f9` and error `#ffbeb8` to roles.
Use amber for the primary filled action and the played part of a timeline.
Use a high-contrast white ring for focus and a check, underline, or clear
label for selection. Give destructive actions their own treatment. Test the
ring around amber buttons and light posters, and measure text and controls
over the actual artwork and scrims. Use device-appropriate sizes from a shared
type, spacing, radius and motion scale. Start with the existing font stack and
Lucide icons. Compare poster, episode and backdrop crops with long titles and
missing art. Define the fallback at the same aspect ratio.

Define examples for primary, secondary, quiet, destructive, icon, filter,
toggle and selection controls. Show default, hover, pressed, focused,
selected, disabled and busy states, including focused-and-selected.
Give each view or action group one visually dominant action. Use icons with
accessible names for familiar playback controls and visible text for choices
or outcomes that need explanation. Follow the reduced-motion preference.
Use sentence case and verbs that predict what OK or tap will do.

| Current copy or pattern | Proposed wording |
| --- | --- |
| “Pick up where you left off” on Home, “Continue watching” in the prompt, “Play / resume” in the form | **Continue Watching** for the shelf. **Resume** for a saved position and **Play** for a fresh start. Show **Start over** where it is meaningful. |
| “My List” and “In My List” as action labels | **Add to My List** and **Remove from My List** when the button immediately changes membership. Show saved state with a check and an accessible state or description. |
| “What are you looking for?” | **Search** as the page title. **Search movies and TV shows** as the field label. |
| “Stay for another story?” and generic setup slogans | **Exit CineSphere?** or a heading that names the task. Use supporting text for consequences, privacy, compatibility or the next step. |
| “Try again” on playback, “Try connection again” on catalog recovery | **Retry playback**, **Retry connection**, **Retry episodes** or **Reconnect to TV**, according to what the action will do. |
| “Play next”, “Stay here”, “That’s a wrap.” | **Play next episode**, **Cancel autoplay** while a timer is active, and **Playback finished** when there is no next episode. |
| “Request connection”, “Approve phone”, “Forget” | **Request pairing** on phone and **Approve pairing** on TV, with the device name and matching code nearby. **Forget phone** in device management. |
| “New pairing code” | **Generate new QR code** if the action renews the scannable link. Call the number users compare the **confirmation code**. |

## Screen direction

| Surface | Design work |
| --- | --- |
| TV shell and Home | Make the current tab and current focus distinct. Reserve the featured area for artwork, title and one lead action. Give Continue Watching and Following strong shelf hierarchy. Keep a useful first focus with an empty or offline catalog. |
| Movies, TV Shows and Search | Use one poster and metadata system across grids and rails. Keep filters and applied state easy to scan. Show a clear path between the TV search keyboard and results. Design initial, loading, empty, failed, cached and partial-result states. |
| Movie and series Details | Prioritize Play or Resume, with Browse episodes directly available for series. Group title and essential metadata before synopsis. Make episodic progress and watched state readable. Give season history and reminders a quieter place after Episodes. |
| My List, Following and Continue Watching | Align save/remove language and visuals across TV and phone. Show progress or the state that explains the next action. Give removal and Undo stable placement for long titles. Retain filters, season, scroll and focused card on return where applicable. |
| Onboarding and Settings | Make Connect catalog and test playback easy to find. Group connection, playback, display/text and phone access by user task. Design field, pending, saved, offline and rejected-credential states. Include startup and fatal recovery. |
| Player and provider handoff | Establish an unobtrusive idle view, readable timeline and control positions that stay predictable across capabilities. Cover loading, paused, seeking, buffering, track changes, credits, ending and failure. Match app-owned handoff chrome with native loading and phone Now Playing. |
| Phone companion | Use two clear destinations, Remote and Browse. Design pairing/reconnect, Remote's D-pad and touch layouts, provider cursor mode, playback, device controls, typing, Now Playing, Browse/Search, title and season details, My List, Continue Watching, cast feedback and Diagnostics. Test one-handed use, narrow screens and landscape. |

## Implementation sequence

Each phase is planned. The ordered backlog owns the open implementation item.
Record actual verification commands and outputs beside each phase as it lands.

| Phase | Deliverable and exit evidence |
| --- | --- |
| 1. Baseline and visual direction | Capture comparable fixture states with real, bright, dark and missing artwork. Produce annotated TV Home, Series Details, player with track picker, and paired phone Remote views plus the pairing approval flow. Compare a refined amber palette with one candidate before locking tokens. Map remote presses for Play, Resume, first episode, Search and track selection. |
| 2. Shared controls and overlay pilot | Land tokens, type, spacing, action variants, focus and feedback patterns. Pilot Audio and Resume to prove popover/panel placement and Back behavior, plus one existing confirmation to prove safe defaults. Capture side-by-side states at normal and larger text. |
| 3. TV catalog and setup | Apply patterns to shell, browsing, Search, Details, library, onboarding, Settings and connection recovery. Walk the existing couch journeys and compare presses, focus and scroll against Phase 1. |
| 4. Player and handoff | Apply the player, tracks, source, setup and recovery decisions across native playback, captured streams, browser preview and Direct provider handoff. Compare bright and dark frames and cover all capability combinations, especially absent Audio or Next. |
| 5. Phone and pairing | Apply the shared visual roles to phone layouts, pairing and TV approval, catalog, playback, power, reconnect and diagnostics. Verify that casting, commands, QR expiry and Back behave through the Direct host. |
| 6. Release acceptance | Review the full UI against the baseline. Run the full check pipeline and build the Direct package. Record physical TV, phone and relevant provider results on an authorized build, with explicit user sign-off. |

### Delegation and integration

| Phase brief | Start after | Handoff |
| --- | --- | --- |
| [1. Baseline and visual direction](visual-overhaul/01-baseline-and-direction.md) | Overhaul brief | Fixture manifest, captures, remote-step counts, selected palette and overlay decisions |
| [2. Shared controls and overlay pilots](visual-overhaul/02-controls-and-overlays.md) | Accepted Phase 1 direction | Integrated token/component APIs and verified Audio, Resume and Exit patterns |
| [3. TV catalog, onboarding and settings](visual-overhaul/03-tv-catalog-and-settings.md) | Integrated Phase 2 | TV catalog and setup changes, matched captures and remote journey checks |
| [4. Player and provider handoff](visual-overhaul/04-player-and-handoff.md) | Integrated Phase 2 | Capability matrix, player/host changes, captures and playback checks |
| [5. Phone companion and TV pairing](visual-overhaul/05-phone-and-pairing.md) | Integrated Phase 2 | Phone/TV pairing changes, viewport captures and Direct host checks |
| [6. Integration and release acceptance](visual-overhaul/06-release-acceptance.md) | Integrated Phases 3–5 | Release evidence, user sign-off and disposition of open acceptance items |

Give each assignee the phase brief, exact base commit and prerequisite
handoffs. Use one dedicated worktree per assignment. Keep the ordered work in
backlog item 37 and the implementation checklists inside these briefs.
An independent assignment in Phases 3–5 can proceed once Phase 2 lands.
For shared changes, agree on the seam before editing. The Phase 3 owner handles
TV shell and catalog recovery in `src/App.tsx`. The Phase 4 owner handles its
playback branches and coordinates any shared key or focus edits with Phase 3.
Phase 5 owns the pairing functions and views, and coordinates the Settings
entry point with Phase 3. Keep changes to Phase 2 primitives with one owner.
Integrate Phases 3–5 one at a time and rerun their cross-surface checks on the
combined candidate.

The repository Playwright configs use fixed localhost ports 5173/4173 (TV)
and 9376 (Direct). Coordinate runs of suites that share ports or use separate
environments. Worktree isolation does not isolate those ports. When delegating
part of a phase, specify its checklist items and the exact file boundary.

Each handoff should include the base and head commit, owned files, checklist
items completed, exact verification commands and results, evidence paths, and
any blocked or deferred item with its reproduction or dependency. The
coordinator records evidence and maintains the backlog after integration.
Physical installs and acceptance follow the existing authorization and sign-off
procedure.

The overhaul uses the existing couch and player records as regression baselines.
The physical acceptance entries and the provider-return reload follow-up remain
tracked in the backlog.
[Design continuation](../../reviews/2026-11-06-design-continuation.md)
· [Native player review](../../reviews/2026-11-13-native-player-design-review.md)
· [Subtitle design](../specs/2026-11-14-subtitle-experience-design.md)

## Acceptance for implementation

- **Visual.** Compare 1080p and 4K TV at normal and larger text, and 320px and
  390px phone widths in portrait and a short landscape viewport. Include 200%
  phone text, reduced motion, narrow panels, long localized titles, missing
  metadata and bright/dark video. Target at least 4.5:1 for normal text and
  3:1 for large text and meaningful control indicators. Keep key touch targets
  at least 44 CSS px and focused controls fully visible.
- **Navigation.** Walk first run → Home → Search → Details → Play → Back,
  Home → Continue Watching → Resume or Start over, and series → season →
  first episode. Keep the existing one-OK first-episode shortcut in the
  one-season fixture. Verify spatial arrows, OK, Back, held Back and media keys,
  keyboard Tab/Escape, pointer dismissal and phone touch. Opening or closing a
  layer must preserve applicable selection, text and scroll and never leak a
  command to the layer below. Compare baseline and new key counts.
- **State and integration.** Cover unavailable, pending, success, failure and
  retry states. Exercise player idle hide, hold-to-seek, audio availability
  changes, subtitle downloads, autoplay cancellation, power cancellation,
  pairing expiry, host sleep/reconnect and provider handoff/return. Use the
  existing browser and Direct suites for the corresponding flows.
- **Checks.** For implementation, run `npm run check:types`, `npm run lint`,
  `npm run check:format`, `npm test`, `npm run test:browser`,
  `npm run test:direct` and `npm run test:native` as applicable. Run
  `npm run check` and `npm run build:direct` for the integrated release.
  Follow the TV acceptance checklist for an authorized install and record
  build identity, QE65S90F couch-distance observations, phone and provider
  results, and explicit sign-off.
  [Package scripts](../../../package.json) · [TV acceptance](../../acceptance.md)

## Plan verification

- [x] Inventory the current routes, controls and overlays at `137b976`.
  `rg -n '<Modal\b' src -g '*.tsx' | wc -l` returned nine call sites.
  Reviewed TV and phone source, native host chrome and existing design records.
  The UI/UX Pro Max focus and design-system searches exited 0.
- [x] Record a proposed treatment for each dialog, the screen and visual
  direction, implementation phases and acceptance. Added backlog item 37.
- [x] Review the documentation diff and run
  `git diff --cached --check -- docs/backlog.md docs/superpowers/plans/2026-12-06-visual-overhaul.md`.
  Exit 0. This plan is based on repository and prior design evidence. Current
  screenshots and device checks are Phase 1 and Phase 6 work.
- [x] Expand all six phases into delegation briefs and link them from backlog
  item 37. Checked the referenced local files and headings, Playwright
  test paths and package scripts. Reviewed the staged documentation and
  ran `git diff --cached --check` with exit 0.
