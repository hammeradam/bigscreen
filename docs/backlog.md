# Open backlog

Single ordered list of work that is written down but not implemented, as of
2026-11-07. Sources: [phone ideas](direct-phone-ideas.md),
[improvement roadmap](improvement-roadmap.md),
[2026-11-01 code-quality review](reviews/2026-11-01-code-quality-review.md) and
[its plan](superpowers/plans/2026-11-01-code-quality-improvement.md), and
[device validation](reviews/2026-10-30-device-validation.md).

Effort is a rough size for one experienced builder: **S** hours, **M** a few
days, **L** a week or more. The physical checks that used to block this list
were signed off on 2026-11-04; see the
[device validation record](reviews/2026-10-30-device-validation.md#outstanding-physical-checks--signed-off-2026-11-04).

## Order

The order is: release confidence, then product work by user value, then work
that needs a TV session or new hardware, then the large or speculative items.

| #   | Task                                                                | Effort        | Track              | Source                                                                 |
| --- | ------------------------------------------------------------------- | ------------- | ------------------ | ---------------------------------------------------------------------- |
| 1   | Verify phone controls and Continue Watching on the QE65S90F         | S             | Device acceptance  | Phone ideas                                                            |
| 2   | Measure catalog navigation on the TV and add a row window if needed | S–M           | Engineering        | Plan Task 11 follow-up                                                 |
| 3   | HTTPS and secure context                                            | L             | Phone              | Phone ideas                                                            |
| 4   | TV screen preview                                                   | L (low)       | Phone              | Phone ideas                                                            |
| 5   | Find the intermittent freeze root cause                             | Investigation | Reliability        | Device validation                                                      |
| 6   | Validate other Samsung models and emulators                         | Deferred      | Compatibility      | Device validation                                                      |
| 7   | Validate the refined interface on the QE65S90F                      | S             | Design acceptance  | [Design record](reviews/2026-11-05-design-iteration.md)                |
| 8   | Continuous design iteration: mobile → TV → mobile (in progress)     | M             | Design             | [Current design record](reviews/2026-11-06-design-continuation.md)     |
| 9   | Movie Night Director: local room, phone ballots and TV reveal       | L             | Product            | [Proposed plan](superpowers/plans/2026-11-06-movie-night-director.md)  |
| 10  | Deploy and validate show tracking and episode reminders             | M             | Release acceptance | [Proposed plan](superpowers/plans/2026-11-07-server-show-reminders.md) |
| 11  | Integrate the demonstrated VidSrc stream handoff and validate on TV | Investigation | Playback           | User request 2026-11-07                                                |
| 12  | Rework the native player chrome                                     | M             | Design             | User request 2026-11-07 · [design](superpowers/specs/2026-11-07-player-chrome-design.md) |
| 13  | Evaluate optional Hungarian source discovery and localized shelves | Investigation | Product proposal | [Repository review](reviews/2026-11-08-nuvio-magyar-http.md) |
| 14  | Validate VidLink web/native playback on the TV | S | Playback | User request 2026-11-08 |
| 15  | Validate Vidy native playback on the TV | S | Playback acceptance | [Implementation evidence](reviews/2026-11-12-vidy-native.md); [Tulsa repairs complete and installed, physical acceptance pending](reviews/2026-11-14-tulsa-capture.md) |
| 16  | Explore CineSphere Channels: a personal television network | L | Product proposal | User brainstorming request 2026-11-13 |
| 17  | Validate Material morphing Loading video screen on the TV | S | Playback design acceptance | [Material loader evidence](reviews/2026-11-14-material-loader.md) |

| 18  | Diagnose native-player stutters and forward skips (in progress) | Investigation | Playback reliability | User report 2026-11-13 |
| 19  | Validate companion diagnostics on phone and TV | S | Device acceptance | [Implementation evidence](reviews/2026-11-14-companion-diagnostics.md) |
| 20  | Diagnose 401 popup while episode continues playing | Investigation | Playback reliability | User report 2026-11-14 |
| 21  | Validate OpenSubtitles setup, search and subtitle switching on the TV | S | Playback acceptance | [Implementation evidence](reviews/2026-11-14-opensubtitles.md) |
| 22  | Validate expanded search results on the TV | S | Catalog acceptance | [Implementation evidence](reviews/2026-11-14-search-candidates.md) |
| 23  | Validate credits Next episode and Skip intro focus on the TV | S | Playback acceptance | [Implementation evidence](superpowers/plans/2026-11-14-contextual-playback-actions.md) |
| 24  | Validate redesigned subtitle selection and search on the TV | S | Playback acceptance | [Implementation and screenshots](reviews/2026-11-14-subtitle-experience.md); build not installed |
| 25  | Validate volume changes leave playback controls hidden on the TV | S | Playback acceptance | [Implementation evidence](reviews/2026-11-14-volume-controls.md); not installed |
| 26  | Validate Continue Watching resume repair on the TV | S | Playback reliability | User report 2026-11-15 |
| 27  | Validate faster, smoother held seeking on the TV | S | Playback acceptance | [Implementation evidence](reviews/2026-11-15-fast-forward.md); not installed |
| 28  | Validate saved OpenSubtitles restore on the TV | S | Playback acceptance | [Implementation evidence](reviews/2026-11-15-opensubtitles-continue.md); real provider and account quota |
| 29  | Verify hosted Turbo cache save/restore across two workflow runs | S | CI acceptance | Remote unavailable; local implementation complete 2026-11-23 |
| 30  | Avoid random port collisions in native HTTP test fixtures | S | Test reliability | Turbo verification 2026-11-23 |




Favicon improvement completed 2026-11-14 and removed from open work; see
[design and verification evidence](reviews/2026-11-14-favicon.md).

## Details and done-when

### 1. Verify phone controls and Continue Watching

2026-11-07: provider progress now uses the same observed samples as the phone
seek bar. Persistence, import after return/restart, resume/start-over and stale
sample rejection are implemented, tested and installed as `eb55ea5d0d1c6521`.
The finished implementation is recorded in [observed provider progress](reviews/2026-11-07-observed-provider-progress.md).
Physical phone/TV acceptance remains pending. Verify an accessible VidSrc video
advances the phone bar, return to the app, reopen Continue Watching, and confirm
Continue and Start over. Cross-origin/unreachable video retains the last valid
position and does not create fake progress.

2026-11-07: user sees no authorization prompt. Investigating actual remote
connection stages. Diagnostics now confirm the command arrives but its native
WebSocket aborts before authorization; volume SOAP returns 401 Unauthorized.
User enabled IP Remote on 2026-11-07. Fresh native authorization still aborts
before approval; configuration change did not resolve it. Native retry now
discards failed/cancelled authorization tasks. Remote-client investigation remains open.

The 2026-11-06 repair replaces generic native volume/power APIs with the TV's
network RenderingControl service and authorized Samsung remote keys. The generic
PowerOff API requires a platform-only reboot privilege. If the volume service is
unavailable, volume also uses remote keys. Remote authorization runs in the
background and never queues a power action: allow the TV access prompt, then
retry the control. The TV certificate is pinned on first use. Device errors now
retain their message and appear beside the controls. Provider casts can replace
the current player through a validated one-shot return marker. Automated checks
are recorded in [the repair record](reviews/2026-11-06-phone-controls-repair.md).
Physical acceptance remains pending explicit user sign-off.

On the QE65S90F, record the build ID and check: volume up/down/mute changes the
TV's own audio in app and provider mode; mute survives a volume change; the
level shown on the phone tracks the TV; **Turn off TV** prompts, powers the set
off, and a refused or unsupported power call shows a readable error without
killing the host. Also start a different movie and episode from phone Browse and
the phone library while a provider is playing; confirm that the selected target
replaces it. Model-specific behavior and any platform-reserved power
restriction need explicit user sign-off.

### 2. TV catalog measurement and row window

The 2026-11-04 desktop run met the 50 ms p95 navigation target (3.4 ms at 1000
cards) but exceeded the 90-rendered-card trigger from 10 pages. Repeat the
measurement on the QE65S90F with the same harness, separating DOM handling from
native dispatch. If the TV p95 or the card trigger still demands it, add a row
window that preserves logical focus IDs, metadata, scroll restoration and Back
restoration; non-focusable spacers must not enter spatial navigation. Otherwise
record the decision to keep the full render. See
[catalog limits](reviews/2026-11-04-catalog-limits.md).

### 3. HTTPS and secure context

Serve the phone UI over TLS with a trustable certificate: generate it on the TV,
put its fingerprint in the QR, and provide a one-time trust step. This is the
gate for PWA install, wake lock, clipboard and microphone access. Certificate
trust is awkward on iOS and Android, so device testing is mandatory.

Pairing no longer depends on this: the phone scans the TV QR with its native
camera over plain HTTP (see the
[QR camera plan](superpowers/plans/2026-11-07-phone-qr-camera.md)). The item
stays open for the other secure-context capabilities.

### 4. TV screen preview

A small live thumbnail of the TV screen on the phone, captured from the native
host or WebView and streamed over the existing transport. Privacy, CPU/battery,
bandwidth and platform capture restrictions apply. Low priority.

### 5. Freeze root cause

Recovered journals end without a managed exception or lifecycle event, so the
termination mechanism is still unknown. Capture `/tv/diagnostics` while a freeze
is present, compare native-tick and app-heartbeat staleness, and keep the
callback-free evaluation path. This is an investigation, not a scheduled build.

### 6. Other Samsung models and emulators

The app is validated on a QE65S90F running Tizen 9.0. Other models, Tizen
versions and emulators need their own package, signing and acceptance pass.

### 7. Refined TV interface acceptance

The design implementation and automated checks are complete; see the
[2026-11-05 design record](reviews/2026-11-05-design-iteration.md). On the QE65S90F,
check supporting-text readability at normal viewing distance, focus rings and
selection states, larger text, missing-artwork episode layouts, and remote
navigation through settings, search and playback dialogs. Record the build ID
and explicit user sign-off. Desktop/browser checks do not close this item.

### 8. Continuous mobile and TV design iteration

User requested continuous alternating design passes on mobile and TV. Finish and
verify each pass, then switch surfaces. Verified through TV pass 11 and mobile pass 11. User confirmed available usage
and requested continuation. Verified through mobile pass 12 and TV pass 13. The user-requested before/after comparison is delivered with six matched views.
Mobile pass 13 complete: active text entry precedes the remote pad and Submit
is adjacent to the input. Short portrait/landscape checks and live typing passed;
see the design record for commands. TV pass 14 complete: Continue Watching undo feedback wraps for long titles
and larger text; 5 browser tests and static checks passed (see design record).
Mobile pass 14 complete: title-specific library play actions and local cast
confirmation verified, including rejection and retry. Next design surface: TV. Record completed passes and evidence in
the design records, keeping this as the single active design task.

Refine the existing React mobile web companion: pairing, connected remote,
buttons/touchpad, playback, text entry and catalog. Keep command behavior and
volume/power work intact. Verify phone portrait/landscape layouts, long text,
keyboard focus, reduced motion, existing Direct integration and production build.
Record results in the mobile design record; physical phone checks need user sign-off.

### 9. Movie Night Director

Planning proposal written 2026-11-06; implementation has not started. Build a
local host-owned evening with scoped guest admission, a bounded movie shortlist,
private phone ballots, TV reveal and explicit launch confirmation. See the
[design](superpowers/specs/2026-11-06-movie-night-director-design.md) and
[implementation plan](superpowers/plans/2026-11-06-movie-night-director.md).
Done when automated domain/protocol/multi-phone flows pass and physical
phone/TV/provider acceptance is explicitly signed off. Future mood AI and group
memory remain proposals, not first-release commitments.

Phone-side My List and Continue Watching implemented 2026-11-06; see the
[implementation and verification record](reviews/2026-11-06-phone-library.md).
Physical phone/TV acceptance is pending user sign-off in that record.

### 10. Deploy and validate show tracking and episode reminders

Software implementation added 2026-11-07: persistent following and history,
TMDB schedules, season actions/undo, TV Following shelf and inbox, paired-phone
follow/watched controls, SQLite API/worker and native private credentials.
`npm run check` exited 0: 218 unit, 143 browser and 58 Direct-host tests;
870 HTTP integration and 29 native policy checks passed. See the
[implementation record](reviews/2026-11-07-show-reminders.md) and
[plan](superpowers/plans/2026-11-07-server-show-reminders.md).
User chose deployment preparation only: container/scheduler files and guides
are prepared; hosting, credentials, real TMDB, deployment and physical acceptance
remain pending. This item stays open until the agreed release checks and
explicit TV/phone/provider sign-off are recorded. Phone push remains a later
choice; specials are excluded from the existing regular-season playback contract.

The user subsequently requested removing the reminder-service setup section
from the UI for now. Connection/address/disconnection controls are removed;
the backend, show following and episode inbox remain. See the
[UI repair record](reviews/2026-11-07-continue-watching-ui-repair.md).

### 11. VidSrc direct-stream integration

2026-11-08: the authorized quality fix is implemented and automatically verified.
Capture compares bounded provider server candidates and transfers the selected
server's validated rendition playlists in memory; the app reconstructs an
adaptive HLS master. Subtitle capture restores the selected server, including
when resource history contains old or repeated request URLs. `npm run check`
exited 0: type checking, lint, formatting and builds passed; 225 unit tests,
162 browser tests, 58 Direct-host tests, 904 HTTP integration checks and 29
native policy/bounds checks passed. `git diff --check` exited 0. The independent
review's source-attribution finding was reproduced and fixed; see the
[quality plan and evidence](superpowers/plans/2026-11-08-vidsrc-quality.md).
The installed TV build was not changed. Installation and explicit physical
TV/provider quality, color/HDR, subtitles and fallback sign-off remain open.

2026-11-08: live quality verification completed for Dune: Part Two (TMDB
693134), using `preview_open` and `preview_evaluate` on the configured .buzz
embed. 480p is not the provider's ceiling: SWM1's master offered only 1148x480
at BANDWIDTH=596463 (decoded 1149x480); VNR's master offered 2148x900 at
BANDWIDTH=2298155 (decoded 2149x900, readyState 4 and advancing playback).
VEM-1 offered 640x268 and 1280x534 at BANDWIDTH=673566/2507470; Auto played
1280x534. Those master/media requests returned HTTP 200. VNY became Unavailable
and the player returned to VEM-1. The Quality menu confirmed each available
rendition. HLS adaptive switching is real on multi-rendition sources. At the
time of this probe the app captured one media playlist without comparing
servers or preserving the master's alternatives; the subsequent implementation
is tracked above.
These are browser observations for one title, not physical TV/provider
acceptance or a catalog-wide maximum. The investigation tab was closed;
runtime code and installed TV build were not changed.

2026-11-08: quality assessment completed by reading `StreamCapture.cs`,
`src/lib/streamHandoff.ts` and `useStreamPlayback.ts` with `rg`, `cat` and
`sed` (exit 0 for the final targeted reads). The handoff captures one supported
media playlist and stops; it does not preserve the master playlist's rendition
choices or automatically upgrade quality. The earlier live sample decoded at
480p; see the [investigation](reviews/2026-11-07-vidsrc-stream-investigation.md).
That sample does not establish the resolution of every title or today's stream.
Public documentation research identified [VidLink](https://vidlink.pro/) and
[VidFast](https://vidfast.to/) as alternative embed candidates. VidLink documents
TMDB movie/episode embeds, resume and progress events; neither candidate's
picture quality or Direct handoff compatibility has been verified here.
The subsequent quality-selection implementation is tracked above; alternative
providers remain research candidates. No runtime changes, deployment or
physical/provider acceptance were performed during this initial assessment.

User explicitly reopened stream extraction on 2026-11-07. Investigation found
and exercised a workable handoff: an independent blank browser page played a
30-second HLS sample, decoded 271 frames and sought to 20 seconds. Full details,
failed attempts and limitations are in the
[investigation record](reviews/2026-11-07-vidsrc-stream-investigation.md).
Research is complete for that example. Standalone runnable proof of concept is
implemented in [experiments/vidsrc-poc](../experiments/vidsrc-poc/README.md);
the production integration is implemented at the user’s request. The user
reported the PoC seems to work; this is not TV acceptance. The integration adds
generation-bound capture, in-memory delivery, an HLS loader with PNG-prefixed
segment preprocessing, provider fallback, regression checks and a signed TV
build. Automated verification on 2026-11-07: `npm run check:types`, `npm run
lint` and `npm run check:format` exited 0; 221 unit tests, 151 browser tests,
58 Direct-host tests, 878 Direct HTTP integration checks and 29 native
policy/bounds checks passed. `npm run build:tv -- --connect … --device
QE65S90FATXXH` exited 0, installed and verified build `bb11e7e38bf32967`; the
app was terminated after launch at the user’s request (do not auto-launch).
A manual TV pass then played most titles but reported one title error and that
the progress bar was not focusable with the remote. The timeline is now a
focusable `player-timeline` slider: Down from Play focuses it and Left/Right
seek without leaving it. HLS failures now name the failing stage (manifest,
segment, format or timeout) instead of a generic message, so the failing title
can be retried and its exact cause reported. `npm run check` exited 0: 222 unit
tests, 152 browser tests, 58 Direct-host tests, 878 Direct HTTP integration
checks and 29 native policy/bounds checks passed. The signed package was
rebuilt and reinstalled without launching. The one-title error was then
identified as a CORS failure on a segment CDN, not a codec or format problem;
a same-origin segment proxy would fix it but is explicitly deferred. A design
for the default-off subtitle menu, provider loading cover and the deferred
proxy plan is in
[the subtitle/cover design](superpowers/specs/2026-11-07-vidsrc-subtitles-cover-design.md),
approved 2026-11-07, with its
[implementation plan](superpowers/plans/2026-11-07-vidsrc-subtitles-cover.md);
implementation completed 2026-11-07 (below).

2026-11-07: subtitle capture and the provider loading cover are now implemented
and installed. The provider page enumerates `#mSubs`, intercepts and fetches
each VTT inside its own session, and posts labels before the playlist handoff;
the host caches the text in memory (validated: 1–64 labels, 64 code points per
label, `WEBVTT` prefix, 256 KB per track, 4 MB total, 12-second budget inside
the 90-second capture deadline) and serves it only to the trusted app document
on claim, so the native menu always starts **Off**. The cover is injected only
for capture-enabled VidSrc launches, mutes provider video and removes itself at
95 seconds with a one-shot expiry, so a provider fallback keeps user-controlled
audio afterwards; Cinezo and the deliberate VidSrc fallback are never covered. The
segment proxy remains unimplemented, so *The Odyssey* still falls back to
VidSrc. Automated verification: `npm run check` exited 0 with 222 unit tests,
158 browser tests, 58 Direct-host tests, 893 Direct HTTP integration checks and
29 native policy/bounds checks. Signed build `70fc7a55a3328516` was installed
with `tizen install` and not launched. Physical subtitle switching, provider
hiding, audio and the *Odyssey* title remain unsigned. Finish with explicit
Samsung/provider user sign-off. No physical or provider acceptance check is
marked passed.

2026-11-07 follow-up: a TV report said subtitles did not load. The live provider
builds `#mSubs` lazily — it is empty until `#bSubs` is clicked — so the capture
script saw no languages and handed off no labels. It now opens the menu, waits
for the language list, skips `Off`/`Upload`/`Loading...`, and reads the `.n1`
label span. A live-page probe captured 35 real `WEBVTT` tracks before the
playlist handoff. `npm run check` exited 0 with 222 unit tests, 159 browser
tests, 58 Direct-host tests, 893 Direct HTTP integration checks and 29 native
policy/bounds checks. Signed build `ca5b7cbc23c3c4aa` was installed with
`tizen install` and not launched. Physical subtitle display still needs user
confirmation; no acceptance check is marked passed.

2026-11-07 follow-up: the provider could still paint before its DOM cover,
because that cover is injected after page load and the page reloads when
hardware video is enabled. The host now raises a native black `Loading video…`
view above the WebView before loading a capture-enabled provider, and lowers it
on return, page error or the 95-second expiry. `npm run check` exited 0 with 222
unit tests, 159 browser tests, 58 Direct-host tests, 900 Direct HTTP integration
checks and 29 native policy/bounds checks. Signed build `51f73b4a4de72d9e` was
installed with `tizen install` and not launched. The visual result still needs
user confirmation; no acceptance check is marked passed.

### 12. Native player chrome rework

2026-11-13 footer focus repaired after user report that Down selects Next instead
of Subtitles. Timeline Down now enters the first enabled footer action; Left/Right
traverse Subtitles → Audio → Next without wrapping, and Up returns to the
timeline. No global-navigation change. The regression failed before the repair;
28 browser and 259 unit tests, type/lint/format/build and diff checks passed.
See the [repair plan and evidence](superpowers/plans/2026-11-13-player-footer-focus.md).
Physical TV acceptance remains open; no install/launch.

2026-11-13 multi-audio selector implemented: Audio icon appears only for multiple
tracks reported by DASH/HLS/native engines, with language/role/channel labels,
actual selection, remote picker and retry/removal cleanup. Real synthetic AAC
DASH/HLS switching preserves position/pause. DASH relay preservation is tested.
Independent review's global dash.js preference leak was reproduced and fixed;
audio choices do not silently change other titles' defaults. Full check passed
259 unit, 192 browser, 58 Direct, 1004 HTTP integration and 37 native policy checks;
final cache-fix verification passed static/build/unit checks and 27 browser cases.
See the [plan and evidence](superpowers/plans/2026-11-13-audio-tracks.md).
HLS alternate-audio group capture remains an open compatibility follow-up:
current VidSrc/Vidy handoffs intentionally accept narrower playlists. Physical
TV/provider/audio-output acceptance remains open; no install/launch.

2026-11-13 subtitle persistence implemented: successful language choices and
explicit Off persist per movie/series in IndexedDB and restore across reloads and
episodes. Unavailable languages remain saved without choosing a different track;
late reads cannot override manual choices. Plain external-track On/Off also
persists without changing global defaults. Independent review found no issues.
`npm run check` exited 0: static/build checks, 257 unit, 189 browser, 58 Direct,
1003 HTTP integration and 37 native policy/bounds checks passed; `git diff --check`
exited 0. See the [plan and evidence](superpowers/plans/2026-11-13-subtitle-preferences.md).
Physical TV/provider acceptance remains open; no install/launch.

2026-11-13 Skip intro implemented: public TheIntroDB episode/duration lookup
runs in the background with a five-second timeout and session cache. Valid intro
ranges expose a manual skip action with remote focus handling and a stable
position even when chrome hides; missing/invalid data and known mismatched
release durations hide it. Type/lint/format/build passed; 253 unit, 33 final
focused browser and 58 Direct tests passed; 1003 HTTP integration and 37 native
policy/bounds checks passed. Initial broad-run settings-focus failure passed in
the focused rerun; full details and review fix are in the
[implementation plan](superpowers/plans/2026-11-13-skip-intro.md).
Live stream/timestamp alignment and physical TV acceptance remain open; no
package installed or launched.

2026-11-13 follow-up implemented: Next episode control during native playback
uses the existing launch action and is hidden for movies/final episodes; removed
the bottom-right remaining-time readout. Type/lint/format/build checks exited 0;
247 unit and 14 focused browser tests passed, including remote Down/Enter
navigation through episodes 1→2→3 and final-episode hiding. Evidence in the
[refinement plan](superpowers/plans/2026-11-13-native-player-refinement.md).
Physical TV acceptance remains open; no install/launch.

2026-11-13: approved refinement implemented: player mute removed, captions is a
transparent icon-only control with accessible language/state and visible focus,
and dedicated media keys share held seek preview/commit-on-release. Added a
finite-duration guard for media keys during loading. Type/lint/format/build
checks exited 0; 247 unit tests, full 177-case browser suite and final 8 focused
player cases passed; Direct rerun passed 58 tests; native checks passed 1003 HTTP
integration and 37 policy/bounds checks. Initial Direct failures and their fixes
are documented in the [refinement plan](superpowers/plans/2026-11-13-native-player-refinement.md).
Independent review resolved; no install/launch. Physical TV acceptance stays open.

2026-11-13 design review complete: user requested no player mute control,
icon-only subtitles and a fast-forward review. Proposed refinement: remove mute,
use a transparent captions icon with accessible state and visible remote focus,
and unify dedicated media keys with the existing held seek preview. Native media
keydown dispatch currently omits the repeat flag, while the browser handler
ignores repeats; repeated native keys can therefore seek immediately rather than
previewing. Implementation remains open. Evidence: targeted Vitest exited 0
(one test), focused Playwright exited 0 (six tests). See the
[review and recommendations](reviews/2026-11-13-native-player-design-review.md).
Physical TV acceptance remains pending user sign-off.

2026-11-13: user requested committing all remaining seek-preview/UI changes.
Verification passed: `npm run check:types`, `npm run lint`,
`npm run check:format` and `npm test` exited 0 (247 unit tests);
`npx playwright test tests/browser/cleaner-viewing.spec.ts` exited 0 (five
browser cases), and `git diff --check` exited 0. The preview/commit-on-release
behavior and timeline styling are committed together at the user’s request.
Physical TV acceptance remains open.

2026-11-08 bug repair in progress: held seeking previews one cumulative target
and commits once on release; timeline focus/thumb styling is simplified; the
native loading cover remains until the captured player starts or shows an error.
Verification: type/lint/format and diff checks exited 0; held-seek unit test
passed; five focused browser tests passed on final run (earlier runs exposed a
stale test duration and one short-video seek flake). Native checks passed 906
HTTP integration and 29 policy checks. `npm run build:tv -- --no-deploy` exited
0; signed build `74dea4a8da6d2566` installed via `tizen install` (exit 0), not
launched. Physical focus, scrub and loading acceptance remain pending.

2026-11-08: user approved held seek acceleration: 10-second taps, 20-second
steps after 1 second and 40 after 3 seconds. Implemented with a controlled 400 ms repeat cadence, direction/release/focus/
suspend resets, and native key-release forwarding. Synthetic phone taps remain
single steps. Verification: `npx vitest run tests/seek-acceleration.test.ts`
passed (1), `npm run check:types`, `npm run lint` and `git diff --check` exited 0;
five focused playback browser tests passed; `npm run test:native` passed 901
HTTP integration and 29 native checks. TV installation and physical held-key
acceptance remain pending.

2026-11-08: continuing the user-requested chrome rework. Timeline thumb, seek
feedback, remaining time, subtitle list layout and menu-aware idle timing are
implemented, including buffered range. Type checking, lint and `git diff --check`
exited 0; five focused browser checks passed. `npm run check` exited 0: 222 unit, 159 browser, 58 Direct-host,
900 HTTP integration and 29 native checks passed. TV installation and physical
acceptance of this chrome pass remain pending.
The scope is a chrome rework, not a full player redesign: a thicker timeline
with thumb, buffered range, focus treatment and a seek time bubble; icon+label
action buttons with fixed widths; removal of the permanent hint sentence in
favour of remaining time; a single-column subtitle list; a `Buffering…` chip;
and an idle hide timer that pauses while the subtitle dialog is open. Control
ids and the 3 s hide behavior stay pinned by existing tests. See the
[design](superpowers/specs/2026-11-07-player-chrome-design.md). Done when the
automated checks in the design pass, `npm run check` is green, and the physical
TV pass is explicitly signed off. The uncommitted subtitle-menu and native-cover
fixes from item 11 remain separate from this work.

### 13. Evaluate Hungarian source discovery and localized shelves

2026-11-08: repository review completed against external commit
`86785f17066c9418b9aceb6bc9f18c8c83b0269d`. Source reads and two isolated
Node assertion probes exited 0; see the [findings and evidence](reviews/2026-11-08-nuvio-magyar-http.md).
This item is a proposal for evaluation, not approval to implement a resolver,
deploy a service or add providers. Evaluate an optional TMDB-ID resolver,
source confidence/language information and Hungarian discovery shelves. Keep
the existing quality work and deferred segment proxy in item 11. Live TV is
a separate possible scope because the current captured player is VOD-only.
Done when the user has selected or declined the direction and, if selected,
the integration constraints and a bounded validation scope are agreed. No
TV, provider or content-availability acceptance has been established.

## Not on this list

Decided 2026-11-02 as won't-do: one-handed/larger layouts, a custom dictation
button, a clipboard button, and a standalone PWA story (it unlocks with HTTPS,
item 3). Provider stream extraction was previously out of scope; the user reopened
it as item 11 on 2026-11-07; see [providers](providers.md).

Scope limits that are not tasks: adaptive streaming, DRM, Samsung AVPlay, track
enumeration, seeking thumbnails, multiple profiles, offline images/streams,
cross-device sync and provider timestamp sync.

Task 0 (packaged library baseline) is closed: the WGT edition and its Chrome 76
host were removed on 2026-11-01, and the packaged Direct app has run on the
target TV since. See the
[library compatibility record](reviews/library-compatibility.md).

## Completed build repair — 2026-11-06

Added explicit System imports to DeviceControls.cs and TizenDeviceControls.cs; the Tizen project does not enable implicit imports. Initial TV build reproduced CS0246/CS0103. Verification: `npm run build` exited 0. `TIZEN_CLI=/Users/hammeradam/tizen-studio/tools/ide/bin/tizen SDB_CLI=/Users/hammeradam/tizen-studio/tools/sdb npm run build:tv -- --connect 192.168.1.87:26101 --device QE65S90FATXXH` exited 0: 831 HTTP integration checks and 29 native checks passed, package built with zero warnings/errors, signed, installed and launched. Automated endpoint verified build `aab5b850554c823f`, native tick age 24 ms and app heartbeat age 283 ms. Physical TV acceptance remains pending explicit user sign-off; no physical acceptance check marked passed.

## Completed observed provider progress — 2026-11-07

Implemented the former exact-provider-resume engineering item using actual
seek-bar observations, without requiring undocumented provider events. Native
and browser verification and installed build identity are in the
[implementation record](reviews/2026-11-07-observed-provider-progress.md).
Physical acceptance stays in item 1.

## Completed automated test check — 2026-11-07

User-requested test check: `npm run check` exited 0. Type checking, lint,
formatting, production and phone builds passed; 218 unit tests, 143 browser
tests, 58 Direct-host tests, 870 direct HTTP integration checks and 29 native
policy/bounds checks passed. No failing tests or code repairs were needed.
Physical TV, phone and provider acceptance was not performed or marked passed.

## Completed Continue Watching and following UI repair — 2026-11-07

Fixed resume-dialog spacing/hierarchy and hour formatting, Manage focus and
scroll visibility, and followed-show button/status layout. Removed the
reminder-service setup UI as requested. `npm run check` exited 0: types, lint,
formatting and builds passed; 218 unit tests, 146 browser tests, 58 Direct-host
tests, 870 HTTP integration checks and 29 native checks passed. See the
[repair and verification record](reviews/2026-11-07-continue-watching-ui-repair.md).
Physical acceptance remains pending; no device checks marked passed.

## Completed show icon controls — 2026-11-07

Follow/Unfollow now uses outline/filled heart icons; Reminders uses bell/bell-off
icons. Accessible labels, pressed states and focus/hover labels are retained.
`npm run check:types`, `npm run lint`, `npm run check:format`, `npm test` (218),
`npm run build`, and `npm run test:browser -- --output=/tmp/bigscreen-icons-isolated-results`
(147) all exited 0. `git diff --check` exited 0. See the
[icon refinement record](reviews/2026-11-07-continue-watching-ui-repair.md#icon-refinement--2026-11-07).
No physical acceptance check marked passed.

## Completed show glyph centering and focus retention — 2026-11-07

Removed inherited SVG text-spacing margins from show icon buttons and retained
focus while toggles save using guarded, aria-disabled controls. Glyph center
checks pass at 1080p/4K. `npm run check:types`, `npm run lint`,
`npm run check:format`, `npm test` (218), `npm run build`, and
`npx playwright test tests/browser/show-tracking.spec.ts tests/browser/ui-refinement.spec.ts --output=/tmp/bigscreen-show-focus-final`
(21) all exited 0. `git diff --check` exited 0. See the
[repair record](reviews/2026-11-07-continue-watching-ui-repair.md#glyph-centering-and-toggle-focus--2026-11-07).
No physical acceptance check marked passed.

## Completed show icon alignment correction — 2026-11-07

Moved heart/bell controls into the Play/My List action row, matched button
heights and removed popovers. Episode status stays below. Verified 1080p/4K
with larger text. `npm run check:types`, `npm run lint`, `npm run check:format`,
`npm test` (218), `npm run build`, and
`npm run test:browser -- --output=/tmp/bigscreen-icon-align-final` (148)
all exited 0. `git diff --check` exited 0. See the
[correction record](reviews/2026-11-07-continue-watching-ui-repair.md#same-row-alignment-correction--2026-11-07).
No physical acceptance check marked passed.

## Completed Home spotlight artwork — 2026-11-07

Increased artwork height, narrowed the content column, removed image dimming
and localized the readability gradients. `npm run build`,
`npx prettier --check src/styles/features-shell.css` and `git diff --check`
exited 0. The isolated three-file Playwright run exited 0: 33 tests passed,
including 1080p/4K layout and Home focus navigation. See the
[verification record](reviews/2026-11-07-home-spotlight.md) for the exact browser
command and initial infrastructure failures. Physical TV appearance remains
unsigned; existing design acceptance in item 7 stays open.

Home spotlight follow-up complete: set minimum height to the requested 75vh.
Build, CSS formatting and diff checks exited 0; the focused Playwright command
in the linked spotlight record exited 0 with 4 tests passed at 1080p/4K.
Physical TV acceptance remains pending.

## Completed VidSrc feasibility investigation — 2026-11-07

Found and tested stream extraction and independent HLS playback for one movie.
Browser evidence: 30.03-second sample, 271 decoded frames, successful seek to
20.000213 seconds. See the [record](reviews/2026-11-07-vidsrc-stream-investigation.md).
Production integration remains item 11; this is not TV/provider acceptance.

### 14. Alternative playback providers

VidLink implementation and automated verification completed 2026-11-08.
`npm run check` exited 0: 226 unit tests, 164 browser tests, 58 Direct-host
tests, 910 HTTP integration checks and 37 native policy/bounds checks passed;
types, lint, formatting and builds passed. `git diff --check` exited 0 and an
independent review found no actionable issues. The installed TV build is unchanged. Scope narrowed after live probes: VidSrc.sh navigated to about:blank, VidFast.vc blocked headless Chromium, and old VidSrc mirrors failed DNS/connection. VidLink exposed title duration, advancing time and subtitles; decoded picture dimensions were not reported. The existing default is unchanged; native VidLink capture is now implemented as recorded below. Physical picture/audio, controls, ads, resume and subtitles need explicit user sign-off. See [research and implementation](reviews/2026-11-08-alternative-providers.md).

2026-11-08: native-stream feasibility investigation completed. Captured an
unencrypted DASH/HEVC MPD; independent dash.js playback and seeking worked for
the supported audio timeline with a test-only provider-header relay. Chromium
reported HEVC unsupported and decoded zero picture frames. The native handoff
remains HLS-only. Three Node/Playwright probes and syntax checks exited 0;
`git diff --check` exited 0. See the [investigation record](reviews/2026-11-08-vidlink-stream-investigation.md).

## Completed VidLink DASH implementation — 2026-11-08

User-authorized implementation is complete. The launch/generation-bound DASH
handoff, bounded in-memory media relay, source expiry/cancellation, codec gate,
SRT-to-WebVTT conversion, progress/resume/Next and VidLink fallback are implemented.
`npm run check` exited 0: 235 unit, 169 browser and 58 Direct-host tests;
956 HTTP integration and 37 native policy checks passed. The final live caption
fix passed 2 focused browser tests; `npm run build:direct` then exited 0 with
956 HTTP checks and zero Tizen target compile warnings/errors.
`git diff --check` exited 0. The live production script captured the MPD and
11 WebVTT languages; the real relay served video/audio init and media fragments
with HTTP 200. See the [implementation record](reviews/2026-11-08-vidlink-native.md)
and [completed plan](superpowers/plans/2026-11-08-vidlink-native.md).
The development package was built but not installed or launched. Physical HEVC
picture/audio, controls, subtitles, quality, seeking, expiry and fallback
acceptance remain in item 14; no device/provider check is marked passed.


## Completed playback source diagnostics — 2026-11-08

The user-authorized implementation is complete. Native-derived provider and
transport, capture/claim/error/release transitions, decoded/presented frame
counters, dimensions and final position are retained in a separate bounded
journal history. Metrics retain their observation timestamp after release.
No source URLs, raw errors, cookies or launch IDs enter the record.
`npm run check` exited 0: 237 unit, 169 browser, 58 Direct-host tests,
972 native HTTP checks and 37 policy checks passed; types/lint/format/builds
passed. `npm run build:direct` exited 0 with zero Tizen compile warnings/errors;
`git diff --check` exited 0. One independent-review finding was fixed and
verified RED→GREEN. See the [completed plan](superpowers/plans/2026-11-08-playback-diagnostics.md)
and [implementation record](reviews/2026-11-08-playback-diagnostics.md).

The development package was built, signed and installed on QE65S90FATXXH as
build `298c3eb216b978b9` with `tizen install`; it was not launched, so the
previous app session stopped. The last pre-install play cannot be attributed:
the installed build at that time (`4bd339c3f86a5717`) predates the new record.
Its journal shows `ProviderOpen` at 21:08:43.759 UTC, `PageLoaded` at
21:08:49.679 and `ReturnToApp` at 21:08:51.313; the newest progress entry is
`movie:1596275` at 0 s of 6162.2 s, updated 21:08:49.788 UTC, with no provider
or transport field. The update was launched and `/tv/build` reported
`298c3eb216b978b9`; live `/tv/diagnostics.current.playback` now reports
`provider: vidlink`, `transport: dash` at stage `CaptureRequested`
(21:23:05.442 and 21:23:29.653 UTC). No `Captured`, `Claimed` or frame stage
was present at inspection, so completed capture/decoded video is still
unproven. Monitored capture/frame verification remains under item 14. No
physical/provider check is marked passed.


### 15. Vidy TV/provider acceptance

Software integration is complete; see the [implementation record](reviews/2026-11-12-vidy-native.md).
2026-11-13: user requested a build and install-only deployment. `npm run
build:direct` exited 0 (1003 native HTTP checks; app build zero warnings/errors;
known `NetworkDeviceControls.cs:93` warning in the Direct test project only).
The clean-tree manifest is commit `3f62311`, build `91896f73b1f4db1f`; the
package was signed with the `bigscreen` profile and `tizen install` exited 0
on QE65S90FATXXH. It was not launched. Now explicitly validate picture/audio,
highest offered quality and sustained playback, remote/phone seek/pause,
subtitles Off and Hungarian timing when available, resume/start-over, Next,
expiry and web fallback. Record build ID and explicit user sign-off. Desktop
probes, generated packages and automated tests do not close this item. Live
playback investigations must start muted.

## Completed Movy/Vidy investigation — 2026-11-12

Research completed; runtime and installed TV unchanged. Published embed contract,
live movie 1080p/2160p decoding, episode 1080p decoding, Hungarian subtitle fetch,
foreign-origin 403 and current MAP rejection are documented in the
[findings](reviews/2026-11-12-movy-vidy-investigation.md). Commands and browser
observations are recorded there. Documentation-link assertions and
`git diff --check -- docs/backlog.md docs/reviews/2026-11-12-movy-vidy-investigation.md`
exited 0. Product suites were not rerun for this documentation-only change.
The proposed remaining work stays in item 15; physical TV/provider acceptance
remains unverified and requires explicit user sign-off.


## Completed Vidy native integration — 2026-11-12

The approved design and inline plan are implemented. Vidy selection, progress
identity/resume, fresh highest-quality capture, bounded native fMP4 HLS relay,
subtitle claims, app controls and provider-scoped one-shot web fallback are
present. One independent review found source/caption races; each was reproduced
with a failing regression and fixed. Muted production capture/relay probes
independently decoded two 4K samples and sought after provider closure; Dune
supplied 24 valid WebVTT captions including Hungarian. These are desktop
observations, not accepted TV/provider tests.

Final `npm run check` exited 0: types/lint/format/builds, 247 unit, 176 browser,
58 Direct-host tests, 1003 native HTTP and 37 policy/bounds checks passed.
The strengthened five capture regressions also passed separately.
`npm run build:direct` exited 0 with zero Tizen warnings/errors, producing the
default-signed development TPK. `git diff --check` and documentation assertions
passed. See the [full evidence and limitations](reviews/2026-11-12-vidy-native.md).
No TV installation or launch occurred. The initial delivery preserved workspace changes without committing them;
the subsequently authorized main merge is recorded below. The remaining ordered work
is physical acceptance in item 15.


## Completed local Vidy merge — 2026-11-12

At the user's request, committed the Vidy integration and its required provider/
diagnostic prerequisites as `524b9c4`, then fast-forwarded main with
`git merge --ff-only feat/vidy-native` (exit 0). The exact integration tree passed
`npm run check` (exit 0): 247 unit, 176 browser, 58 Direct-host, 1003 native HTTP
and 37 policy checks, plus types/lint/format/builds. Post-merge `npm test` exited
0 with 247 tests passed. `git diff --check` exited 0. All five unrelated
seek-preview/UI files were restored byte-for-byte and remain uncommitted.
No remote is configured; nothing was pushed, installed or launched on TV.
Physical Vidy acceptance remains open in item 15.


### 16. CineSphere Channels — personal television network proposal

2026-11-13: proposed after the user asked for a big new feature. Concept only;
no design approval or implementation scope is implied.

Turn the library into personal channels with an On Now / Up Next guide:
Science Fiction, Comfort Shows, a director retrospective, Hungarian-language
picks when available, or a recurring Friday premiere. Series preserve episode
order; movies and episodes form deliberate programmes rather than random shuffle.
Use the paired phone to arrange programmes and keep the TV focused on watching.
Offer join-in-progress, start-over and save-for-later where playback permits.

The first candidate scope is a finite evening schedule with a few channels;
the larger vision adds recurring schedules and household tastes. The main
product choice to settle is whether tuning in joins a shared running schedule
or starts a fresh programme for the viewer. Playback availability and seek
support must be established honestly; no catalog entry alone guarantees a stream.
Do not retain expiring stream URLs as a schedule. This is distinct from the
existing Movie Night Director's one-evening shortlist and voting proposal.

Next: discuss the viewing experience and choose a scope/approach, then follow
normal design and implementation planning. No TV/provider checks are marked passed.

### 17. Morphing video loader

2026-11-15: artwork loading-cover enhancement completed. Native and web covers
now show the selected title's landscape backdrop (poster fallback), faded
behind a black gradient and vignette. Missing/failed artwork stays black.
Launch-scoped context prevents stale title images. `npm test` passed 274 tests;
`npm run test:native` passed 1084 + 37 checks; the targeted browser suite passed
10 tests with an isolated output directory. Tizen build returned zero
warnings/errors; lint, formatting and whitespace checks passed. Independent
review found no issues. [Exact commands and evidence](reviews/2026-11-15-loading-artwork.md).
No TV installation occurred. Remaining item 17 acceptance includes artwork
loading/cropping/contrast, native gradient rendering, smoothness, title changes
and provider handoff/Back, requiring explicit user sign-off.

2026-11-14: Material loader implementation complete. Both covers use the seven
upstream filled shapes, shared matched cubic data and spring/rotation motion.
`npm run test:native` exited 0 (1079 integration + 37 policy checks);
`npx playwright test tests/browser/stream-capture-script.spec.ts` exited 0
(9 passed); `npm test` exited 0 (271 passed). Tizen Release compilation returned
0 warnings/errors. Targeted lint/formatting and `git diff --check` passed.
Independent review found no actionable issues. See the
[completed implementation and exact evidence](reviews/2026-11-14-material-loader.md).
No installation was performed. Remaining work is physical TV appearance,
smoothness and provider handoff/Back acceptance, requiring explicit user sign-off.

2026-11-14 source follow-up: located the actual Android implementation chain in
public upstream source: [T3 AppActivityIndicator.android.tsx](https://github.com/pingdotgg/t3code/blob/main/apps/mobile/src/components/ui/AppActivityIndicator.android.tsx)
uses Expo's LoadingIndicator;
[Expo LoadingView.kt](https://github.com/expo/expo/blob/main/packages/expo-ui/android/src/main/java/expo/modules/ui/LoadingView.kt)
calls AndroidX Material 3 Expressive
[LoadingIndicator.kt](https://github.com/androidx/androidx/blob/androidx-main/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/LoadingIndicator.kt).
The default indeterminate sequence is SoftBurst, Cookie9Sided, Pentagon, Pill,
Sunny, Cookie4Sided, Oval, with spring morphing and rotation. Use this upstream
geometry/motion as the implementation reference rather than the desktop
MorphIcon utility or a guessed sequence. Public source retrieval succeeded
(HTTP 200); these are current upstream sources, not a verified source revision
of the user's installed mobile binary. Product changes and TV acceptance remain
open.

2026-11-14: user supplied a T3 mobile screen recording clarifying the intended
animation. Reference inspection shows a solid filled shape morphing between
rounded and scalloped/flower-like silhouettes, with changes in orientation.
The existing thin circle/diamond/triangle/square outline does not match this
reference. Reopen visual implementation under this item: match the supplied
shape language and motion in native and web covers, then run automated checks;
physical TV acceptance still requires explicit user sign-off. Reference inspection
completed with `swift /tmp/inspect-loader.swift <attachment.mp4>` (exit 0;
24 sampled frames across 9.5954 seconds). No product code changed in this
clarification pass. The previous implementation evidence below is historical,
not acceptance of the newly clarified design.

2026-11-13: implementation complete; see [implementation and verification](reviews/2026-11-13-video-loader.md). Native build passed with 0 warnings/errors; `npm run test:native` passed 1007 integration and 37 policy/bounds checks; `npx playwright test tests/browser/stream-capture-script.spec.ts` passed 9 tests. On the TV, confirm the white outline morphs smoothly above the loading label, provider imagery stays covered, and playback/Back removes the cover. Explicit user sign-off remains pending.


### 18. Native-player stutters and forward skips

2026-11-13: investigation in progress. Read-only `sdb devices`, temporary
`sdb forward tcp:19376 tcp:9376`, and GET `/tv/diagnostics` and `/tv/build`
confirmed connected QE65S90FATXXH, build `116c0203f428dbc4`, current VidLink/DASH
session at 1728×720, paused at 908.463 s. No playback was launched or altered.
Existing telemetry omits waiting/stalled/seeking events and cannot attribute
the reported jump. Installed dash.js 5.3.0 enables large gap jumps by default
(`dist/modern/umd/dash.all.debug.js`, `_jumpGap`); this is a hypothesis, not
a confirmed cause. Immediate buffering/seek telemetry is implemented and verified (see completed
record below). The instrumentation was installed with build `ed8b54784a66974d` during the
Vidy handoff repair below. Remaining work: collect an occurrence on that build
before changing recovery policy.
Physical reproduction and user acceptance remain open.


## Completed stutter diagnostic instrumentation — 2026-11-13

`observeStreamDiagnostics` now samples waiting/stalled/seeking/seeked immediately
and retains buffering until playback resumes. A network `stalled` event with
healthy buffered playback remains playing. Native validation accepts distinct
Buffering/Seeking stages through the existing bounded, launch-scoped journal.
No URLs or raw errors were added. Regression covers low-ready-state seeks,
waiting persistence, recovery and listener cleanup; native regression covers
acceptance of the new stages. Both regressions failed before implementation.

Verification: `npx vitest run tests/playback-diagnostics.test.ts` exited 0
(3 passed); `npm test` exited 0 (260 passed); `npm run test:native` exited 0
(1009 integration and 37 policy/bounds checks; existing CS8602 warning in
NetworkDeviceControls.cs:93); `npm run check:types`,
`npx eslint src/lib/playbackDiagnostics.ts tests/playback-diagnostics.test.ts --max-warnings 0`,
`npx prettier --check src/lib/playbackDiagnostics.ts tests/playback-diagnostics.test.ts`
and `git diff --check` exited 0. Temporary SDB forwarding was removed.
No installation, playback interruption or physical acceptance occurred.
This closes the instrumentation work only; diagnosis/reproduction stays in #18.


## Completed Vidy native handoff repair — 2026-11-13

TV diagnostics showed Vidy/HlsFmp4 CaptureRejected at generation 10, attempt 4.
A fresh muted production capture of tv:84773:2:5 reproduced native registration
failing with `Unsupported Vidy address`: its manifest is hosted on the existing
moon CDN, but all 613 init/media references use `emptytower.top`. The native
relay now permits that exact observed host in both resource validation and
connection handling. Existing HTTPS, public-IP, path, redirect, byte/concurrency
and expiry bounds remain. No wildcard or arbitrary-host fallback was added.
The capture script's playlist-host rules were unchanged.

Regression tests reproduce fragment-host registration and host-controller
CaptureRejected before the fix; after the fix they verify opaque rewrite,
fragment fetch, return to the app and rejection of deceptive/unknown hosts.

Verification commands and results:

- `npm run test:native`: exit 0; 1014 integration and 37 policy/bounds checks.
  The RED run failed on Unsupported Vidy address as expected. Existing CS8602
  in NetworkDeviceControls.cs:93 remains in the Direct test project.
- `node /tmp/bigscreen-vidy-fixed-production.mjs`: exit 0. Actual production
  capture and C# relay, provider context closed before independent playback;
  muted decode 3840×1600, 53 frames at 2.014 s, seek advanced to 21.004 s,
  seven HTTP 200 responses, no fatal hls.js errors. This is desktop evidence.
- `npx playwright test tests/browser/vidy-capture.spec.ts tests/browser/vidy-handoff.spec.ts`:
  exit 0, 7 passed.
- `npm run build:direct`: exit 0; final Tizen build 0 warnings/0 errors.
- `git diff --check`: exit 0.

Signed with `bigscreen` after preserving the previous signed package under
artifacts/rollback. Signature check and embedded-manifest equality check passed
for build `ed8b54784a66974d`. `node scripts/release.mjs install --signed
<absolute signed package path> --device QE65S90FATXXH` exited 0, reporting
`Tizen application is successfully installed.` Installation closed the running
session; the app was not launched. Temporary SDB forwarding was removed.
Physical Vidy picture/audio, highest quality, sustained playback and controls
acceptance remain in #15 and require explicit user sign-off. No TV playback
check is marked passed by this repair.


## Completed Vidy false startup timeout repair — 2026-11-14

2026-11-14: TV build ed8b54784a66974d handed off Vidy at 3840×1600,
then emitted StartupTimeout exactly 30 seconds after claim at position 28.039 s.
Both exposed frame counters stayed zero. User explicitly confirmed moving
picture and sound before the error. Startup required positive frame
counters, unlike DASH. The watchdog now clears on a playing event with video
dimensions; actual decoded/presented counters remain separate diagnostic
evidence. Merely loading dimensions without playing still times out.
This sign-off confirms picture/sound only, not sustained playback acceptance.


Verification for the startup repair:

- `npx playwright test tests/browser/vidy-startup.spec.ts` before the fix: exit 1,
  real video with zero exposed counters hit the false startup error.
- `npx playwright test tests/browser/vidy-startup.spec.ts tests/browser/vidy-handoff.spec.ts tests/browser/audio-tracks.spec.ts`:
  exit 0, 7 passed. Covers zero-counter real playback surviving the deadline
  even after pausing, metadata without playback still timing out, handoff and
  audio selection. Uses local muted video, not provider media.
- `npm test`: exit 0, 260 passed.
- `npm run check:types`, targeted ESLint with `--max-warnings 0`, targeted
  Prettier check and `git diff --check`: exit 0.
- `npm run build:direct`: exit 0; 1014 native integration checks and final
  Tizen build 0 warnings/0 errors.

Preserved previous signed package and manifest under artifacts/rollback, signed
with bigscreen, verified signature and exact embedded-manifest equality for
build `5cddeb48b24a96c5`. `node scripts/release.mjs install --signed
<absolute signed package path> --device QE65S90FATXXH` exited 0 with successful
installation. App was not launched. User should reopen Vidy and check playback
beyond 30 seconds; this remains part of #15, not marked accepted.


## Completed Vidy host-policy repair — 2026-11-14

2026-11-14: build 5cddeb48b24a96c5 records Vidy CaptureRequested at
23:05:35 UTC and CaptureRejected at 23:05:39 UTC (attempt 2, generation 4).
No app claim or video dimensions were recorded for this attempt. Inspect a
fresh muted capture for movie:687163 and reproduce the native rejection before
changing validation. Distinct from the repaired zero-counter startup timeout.

2026-11-14 scope update: user requested allowing all hosts rather than adding
individual CDNs. Supersedes the per-host patch approach for this item. Accept
HTTPS resources named by the captured Vidy playlist, retain /vd/ path rules,
DNS-to-public-IP validation and pinned connections, redirect revalidation,
opaque registered IDs and existing limits. Capture must likewise accept a fresh
observed playlist from a new CDN. Test unknown CDN names and local-address
blocking before rebuilding/installing. No arbitrary URL proxy endpoint.


Implementation and verification for the host-policy repair:

Fresh muted capture of Project Hail Mary (movie:687163) reproduced registration
rejection: its 1566 init/media references use greenkite.top, unlike the earlier
episode's emptytower.top. The user then requested allowing all hosts. Both
VidyCapture and VidyHlsRelay now accept new HTTPS media hostnames instead of a
fixed CDN list. They remain scoped to observed /vd/ playlists and their
registered resources; no caller can supply an arbitrary URL to the HTTP relay.
Native DNS answers are filtered to supported public IPs and pinned for the
connection; literal local addresses are rejected during registration as well.
Redirects repeat URI and connection checks. Existing expiry, size, concurrency,
no-cookie, authorization and generation/claim rules remain. This supersedes
the per-CDN approach of the 2026-11-13 repair; its historical record is retained.

- `npm run test:native`: new arbitrary-CDN regression failed before the policy
  change; final exit 0, 1025 integration and 37 policy/bounds checks. Tests cover
  new playlist/fragment hosts, redirect to a new host, real localhost DNS
  rejection, private literal/IPv6 rejection, credentials/HTTP/port rejection,
  opaque claims and no arbitrary upstream URL parameter. Existing CS8602
  warning remains in NetworkDeviceControls.cs:93 in the Direct test project.
- `npx playwright test tests/browser/vidy-capture.spec.ts`: new-host capture
  failed before the script fix (5 passed/1 failed). Final combined command
  `npx playwright test tests/browser/vidy-capture.spec.ts tests/browser/vidy-handoff.spec.ts tests/browser/vidy-startup.spec.ts`
  exited 0 with 10 passed.
- `node /tmp/bigscreen-hailmary-fixed-production.mjs` with the final native
  relay: exit 0; fresh actual capture, provider context closed, independent
  muted decode 3832×2152, 53 frames at 2.013 s, seek advanced to 21.004 s,
  seven HTTP 200 responses, no fatal hls.js errors. Captured valid English
  WebVTT (126035 characters). These are desktop observations.
- `npm run build:direct`: exit 0, 1025 integration checks; final Tizen build
  0 warnings and 0 errors.
- `npm run check:types`, targeted ESLint (`--max-warnings 0`), targeted Prettier
  check and `git diff --check`: exit 0.

Preserved the previous signed package/manifest, signed with bigscreen, checked
signature and exact embedded-manifest equality for build `6d851860aaa5be82`.
`node scripts/release.mjs install --signed <absolute signed package path>
--device QE65S90FATXXH` exited 0 with successful installation. App was not
launched. Temporary SDB forwarding was removed. Reopen the movie with Vidy;
physical movie playback/subtitle acceptance remains in #15, pending user sign-off.


2026-11-14 search-ranking verification also found diagnostics work still open:
`npm test` exited 1 (266 passed, one failure: `uses current TV mode to distinguish
a closed provider from web fallback`); `npm run check:types` and `npm run build`
exited 1 with TS2554 in `tests/phone-diagnostics.test.ts:116–117` (three arguments
passed to a function accepting one or two). These diagnostics files were not
changed by the search-ranking task. Resolve within this existing diagnostics item.


## Completed companion diagnostics — 2026-11-14

TV and phone logs, categorized errors, live player details and resolution,
metrics freshness, errors-only filtering and safe JSON export are implemented.
`npm test` passed 267 tests; `npm run test:native` passed 1035 HTTP and 37 policy
checks; combined phone browser run passed 60 tests, with the 2 diagnostics
tests passing again after review fixes. Types, targeted ESLint/Prettier and
`git diff --check` passed. `npm run build:direct` succeeded with final Tizen
0 warnings/0 errors. See [exact commands and evidence](reviews/2026-11-14-companion-diagnostics.md).
The intermediate red test/TS2554 recorded above is resolved. No TV contacted.

### 19. Validate companion diagnostics on phone and TV

Implementation is complete; only physical acceptance remains. Sign/install the
updated build, open Diagnostics on a paired phone during playback, and confirm
actual resolution, player transitions/fallback/Back, errors, disconnect/recovery
and JSON download. Explicit user sign-off remains pending.


### 20. Diagnose 401 popup during continued playback

2026-11-14: user reported a 401 popup while the episode continued playing.
Source inspection found separate phone authorization/device-control errors and
fatal HLS errors; HLS stops further loading without explicitly pausing buffered
video. Neither path is confirmed as this incident's cause. User clarified that the
popup appeared on the TV while watching normally, without using controls.
User further clarified that it persisted with “Back to details” and “Try
again” actions. This rules out the six-second native banner hypothesis and
matches the app playback recovery UI in `PlayerModals.tsx`. The HLS fatal-error
handlers in `useStreamPlayback.ts` call `stopLoad()` and set the persistent
error, but do not pause the media element or discard its buffered video.
`useVideoPlayback.ts` does not clear that error on playing/time updates. This
explains how the recovery overlay can coexist with continued buffered playback;
it does not establish why the upstream request returned 401 or whether video
continued beyond its existing buffer. Need provider/error wording or incident
logs to determine request failure and recovery policy. No playback code changed;
automatically clearing the error while loading remains stopped would hide a
real failure. A subsequent `sdb devices` exited 0 with no devices listed;
live diagnostics could not be retried. `git diff --check -- docs/backlog.md`
exited 0 after this clarification. Investigation remains open.

Evidence: `sdb devices` exited 0 and listed QE65S90FATXXH connected;
`sdb forward tcp:19376 tcp:9376` exited 0. Python urllib GETs with
`X-CineSphere-TV: 1` to `/tv/diagnostics` and `/tv/build` failed with connection
reset and connection refused respectively, so no live diagnostic snapshot was
obtained. No physical playback/provider check is claimed passed.

### 21. OpenSubtitles provider and TV acceptance

Implementation completed 2026-11-14; see the
[implementation record](reviews/2026-11-14-opensubtitles.md) and
[completed plan](superpowers/plans/2026-11-14-opensubtitles.md).
`npm run check` exited 0: 268 unit, 209 browser, 60 Direct-host browser,
1069 Direct HTTP integration and 37 native policy/bounds checks passed.
Tizen Release compilation exited 0 with zero warnings/errors. Independent
review findings were fixed and covered. No TV installation was performed.

Remaining acceptance: on an updated TV build, configure a real OpenSubtitles
key/account, search a movie and an episode, change language with the remote,
load a result alongside existing tracks and with no provider tracks, switch
back/Off, and confirm readable quota/error handling. Record build ID and explicit
user sign-off. Automated fixtures do not close real-provider or physical checks.


2026-11-14 follow-up: user reports search says OpenSubtitles unavailable after
credential setup. Investigation in progress: current search query is unsorted
and HTTP redirects are disabled; official provider documentation specifies
alphabetical canonical queries and HTTP 301 responses for unsorted searches.
TV is attached in `sdb devices`, but forwarded build/status requests fail with
connection reset/refused, so no live app or credential access is claimed.
Canonicalization regression reproduced in native fixtures and fixed using
ordinal-sorted search parameters. Repair completed: `npm run test:native` passed 1073 Direct HTTP + 37 policy
checks; `npm run build:tv -- --no-deploy` passed. Signed build
`955f73128d18a1a1` installed and launched on QE65S90FATXXH after reconnecting
transport; `release.mjs verify` matched that build. Stored API key was retained;
an automated search through the TV native service returned 36 results. Exact
commands and evidence are in the [repair record](reviews/2026-11-14-opensubtitles.md#search-repair-after-credential-setup--2026-11-14).
Physical menu/rendering and provider acceptance still require user sign-off.

2026-11-14 download follow-up: user confirms search now lists subtitles, but
selecting one cannot load it. Investigation started: trace native download-link
validation/fetch, conversion and browser track staging before choosing a fix.
Search-only repair did not verify real file download/rendering. Reproduced
through the live native service: file 8628563 fails conversion with “That
subtitle format could not be loaded.” Adding bounded metadata-only diagnostics
identified an 18-byte non-subtitle response (no compression, BOM, header or
timings). Provider `/infos/formats` lists `webvtt`, while our request used the
unsupported `vtt`. Fixed with a failing-then-passing request-format regression.
`npm run test:native` passed 1074 HTTP + 37 policy checks; signed build
`41d4b2cd4ea78999` built, installed, launched and verified. A real native download
returned 65,340 WebVTT characters; headless browser parsed 1081 cues. Temporary
diagnostics removed. `npx playwright test tests/browser/opensubtitles.spec.ts`
passed all 4 tests after synchronizing the language test with initial menu
focus. Repair complete; physical rendering/sync and provider acceptance still
await explicit user confirmation.

### 22. Expanded search results on the TV

2026-11-14: candidate fetching and popularity ranking are implemented and
verified locally; see [completed implementation evidence](reviews/2026-11-14-search-candidates.md).
On an updated build search for “tro”, confirm Troy is available and navigation
remains responsive, then try a full title and Back restoration. No TV was
connected or installed during this repair. Physical acceptance needs explicit
user sign-off.

### 23. Contextual playback action focus on the TV

2026-11-14: implementation, automated checks and independent review complete.
Next episode is revealed and focused once on entry into valid credits when a
playable next episode exists. Skip intro is visible before its start and takes
focus at its start (updated by the [early Skip intro change](superpowers/plans/2026-11-14-early-skip-intro.md)). Both allow
manual navigation; menus, buffering and errors retain their focus behavior.
`npm test` exited 0 (270 passed); the contextual browser suite exited 0 (12
passed); broader player suites passed 35 of 36 cases, with the existing settings
focus case passing its isolated rerun. Types, lint, targeted formatting, build
and `git diff --check` exited 0. Exact commands and results are in the
[completed implementation record](superpowers/plans/2026-11-14-contextual-playback-actions.md).

Remaining: on an updated TV build, confirm real stream/marker alignment,
automatic focus at intro/credits, remote activation and moving focus away.
No build was installed; physical acceptance requires explicit user sign-off.

## Completed early Skip intro — 2026-11-14

Skip intro is now visible before the intro starts and remains available until
its end. Early activation jumps directly to the validated end. Automatic focus
occurs on intro entry, with manual navigation preserved. Scoped review found
no actionable issues. `npm test` exited 0 (271 passed);
`npx playwright test tests/browser/skip-intro.spec.ts` exited 0 (14 passed).
Types, lint, targeted formatting, build and `git diff --check` exited 0.
[Exact commands and results](superpowers/plans/2026-11-14-early-skip-intro.md).
No TV installation or acceptance occurred; remaining acceptance stays in #23.

### 24. Redesigned subtitle experience acceptance

Implementation completed and automatically verified 2026-11-14; see
[verification and screenshots](reviews/2026-11-14-subtitle-experience.md).
16 subtitle browser checks and 271 unit tests passed; types, lint, formatting,
production build and whitespace checks returned 0. The user explicitly
prohibited installation, so the installed build was not changed.

After a future authorized installation, check viewing-distance readability,
long-list remote focus, direct language selection, setup/search Back behavior,
real OpenSubtitles downloads/errors and preservation of working subtitles on
replacement failures. Close only with explicit user TV/provider sign-off.

### 25. Volume changes during playback

Implementation and local verification completed 2026-11-14; see
[verification evidence](reviews/2026-11-14-volume-controls.md). Installation was
explicitly prohibited by the user. After a future authorized installation,
confirm volume up/down and mute leave hidden playback controls hidden and TV
volume still changes. Physical acceptance requires explicit user sign-off.


### 26. Continue Watching resume repair on the TV

2026-11-15: startup persistence repair and automated verification completed;
see [investigation and exact commands](reviews/2026-11-15-continue-watching.md).
Early progress samples could overwrite the saved resume point before metadata
initialization. The failing regression now passes; 23 targeted browser checks,
272 unit tests, types, scoped lint/format and whitespace checks passed.
No build installed. Live TV diagnostics were unreachable, so the incident's
physical event order is unconfirmed. On a future updated build, start Vidy from
home Continue Watching and verify saved movie/episode positions and Start over.
Close only with explicit user TV/provider sign-off.


### 27. Faster, smoother held seeking acceptance

Implementation and local verification completed 2026-11-15. User chose to retain
hold-to-scan/release-to-play. Elapsed-time animation-frame previews replace the
400 ms steps, with precise 10-second taps and continuous acceleration up to
600 media seconds/second. One media seek is committed on release, including
after delayed frames; reversal, bounds and cancellation remain covered.
`npm test`: exit 0, 274 passed. Targeted browser run: exit 0, 3 passed;
broader cleaner-viewing/playback run: exit 0, 29 passed. Types, targeted lint,
formatting, build and `git diff --check`: exit 0. Independent review found no
actionable issues. See [exact commands and evidence](reviews/2026-11-15-fast-forward.md).

No build installed. On a future updated TV build, check smooth movement, longer
holds, release accuracy, reversal and short taps with the physical remote.
Actual TV/provider acceptance remains pending explicit user sign-off.


### Continue Watching investigation — completed 2026-11-22

Autonomous investigation complete: two controlled browser reproductions show
unconfirmed resume seeks and retry initialization can lose the saved position;
source inspection also found Vidy's timestamp is not parsed by native fallback
resume enforcement. Runtime behavior unchanged. The targeted browser run exited 0
with 24 ordinary passes and 2 documented expected failures; 18 unit tests, types,
scoped lint/format and whitespace checks passed. Exact commands, limits and
recommended fixes are in [the investigation record](reviews/2026-11-22-continue-watching-investigation.md).
The resulting resume repair (originally #29) is now complete; physical acceptance remains #26.

## Completed resume reliability repair — 2026-11-23

User confirmed #29 complete. Repair commit `dd42ef6` is on the separate
`fix/continue-watching-resume` branch; this tooling task does not merge it.
Physical TV/provider acceptance remains in #26. The original scope follows:

Preserve the intended resume target independently of published live progress;
confirm the seek before allowing startup samples to overwrite it. Reset the
initialization gate before retries reload or detach a source. Parse Vidy's
`progress` parameter in native fallback resume enforcement, with provider-specific
validation. Convert the two expected-failure reproductions into ordinary passing
regressions and add native timestamp coverage. No repair or TV installation was
performed in the investigation. Physical TV/provider acceptance remains pending
explicit user sign-off under #26.

## Completed Turborepo integration — 2026-11-22

Implemented the incremental single-package approach: pinned Turbo 2.11.13 with
npm 11.17.0 metadata, cached checks and web/phone bundles with declared inputs
and outputs, ignored local cache, GitHub Actions cache persistence and README
command guidance. Native checks precede the sequential browser suites and always
execute. Packaging, signing, deployment, release manifests and reminder jobs stay
outside caching. Independent review found no actionable issues.

Verification:
- `npm install --save-dev --save-exact turbo@2.11.13`: exit 0; 2 packages added,
  0 audit vulnerabilities; existing TypeScript peer-dependency warnings.
- `npm ls turbo --depth=0`: exit 0, turbo@2.11.13.
- `npm run check -- --dry=json`: exit 0; eight tasks, browser aggregator depends
  on both bundles and uncached native checks; no release/device tasks.
- `npm run check`: exit 0; eight successful tasks, 281 unit tests, 242 browser
  tests, 60 Direct browser tests, 1084 native HTTP and 37 policy/bounds checks.
  Nested TV and phone builds reported cache hits. Existing expected-failure
  resume reproductions were retained; no physical-device check was performed.
- `npx turbo run check:types lint check:format test build:web bundle:phone`:
  subsequent exit 1 as concurrent work under #29 added `resume-seek.test.ts`
  (5 failures, 281 passes). The changed input correctly missed cache. These
  unrelated source/test edits were preserved; this is not a current all-green
  claim for the moving shared checkout.
- `npx turbo run build:web bundle:phone`: exit 0 in the checkout and again in
  a temporary source snapshot used to avoid concurrent edits during cache probes.
- `python3 /tmp/bigscreen-turbo-verify.py` in `/tmp/bigscreen-turbo-stable`:
  exit 0. Verified task ordering, uncached native/browser tasks, release exclusion,
  hits for types and both bundles; source/shared-protocol, public asset,
  tsconfig, finalizer, native contract, `.env*` and `VITE_*` hash invalidation;
  exact restoration of temporary inputs. Removed generated bundle directories
  in the snapshot, ran `npx turbo run build:web bundle:phone --output-logs=hash-only`
  (exit 0, three cache hits), and compared every restored file by SHA-256:
  identical TV output (8 files) and phone output (4 files).
- `npx prettier --check package.json package-lock.json turbo.json
  .github/workflows/quality.yml`: exit 0, all matched files use Prettier style.
  `git diff --check -- package.json package-lock.json turbo.json
  .github/workflows/quality.yml .gitignore README.md docs/backlog.md`: exit 0.
  CI workflow configuration was inspected locally; no hosted Actions run is claimed.


### 29. Hosted Turbo cache acceptance

Local implementation is complete (see the completed follow-up record below).
`git remote -v` listed no remotes and `command -v gh` exited 1, so no hosted
workflow was dispatched and no remote or push was added. Once a GitHub remote
is available and publishing is authorized, run Quality twice on the same commit.
Record both run URLs, successful first-run cache save, second-run restored key
and cacheable-task HIT statuses, and passing warm-audit reports in both
`turbo-cache-evidence` artifacts. Manual workflow dispatch is enabled. Local
cache verification does not close this hosted acceptance item.


### 30. Avoid random port collisions in native HTTP test fixtures

The first Turbo follow-up full check exited 134 in `test:native` with
`HttpListenerException (48): Address already in use` at `DirectFixture.cs:36`
during `ProtocolCases.CastCommand`. The fixture picks a random port from
19000–38999 without reserving/retrying it; local listeners include ports in
that range. Do not terminate unrelated listeners. Close when fixture startup
reliably obtains an available port (with coverage for a bind collision), and
repeated `npm run test:native` runs pass. The exact conflicting port was not
reported, so no particular listener is established as the cause. This is
outside the Turbo configuration task; the retry passed without a native-code change.


## Completed Turbo cache follow-up implementation — 2026-11-23

Added `npm run check:turbo`: 23 durable regression/integration checks run in a
disposable source snapshot, leaving active source and bundle outputs untouched.
Snapshot symlinks are copied as independent contents and tracked deletions are
preserved. Vite's actual module graph (including repository modules outside
`src`) must be covered by cache inputs. Cold/warm run summaries verify execution
and hits; missing output directories must restore byte-identical files.

TV/phone inputs now follow their source boundaries and shared platform code.
Public TV builds still require the broad type check, with no dependency hash
forcing unrelated phone/test edits to rebuild the TV bundle. Lint/format inputs
track actual file types and configuration (including `.gitignore` and nested
EditorConfig/Prettier configuration). CI has separate cache restore/save steps,
manual dispatch, a six-task warm-cache audit and downloadable JSON evidence.
No workspace package split was justified by the current import/dependency layout.

Verification evidence:
- `npm ci`: exit 0; baseline `npm test`: exit 0, 281 passed.
- `node scripts/check-turbo.mjs` before input changes: exit 1 as intended,
  phone-only CSS invalidated the TV bundle. Review regression probes also failed
  before fixes for symlink isolation and undeclared imports outside `src`.
- `npm run check:turbo`: exit 0, all 23 checks passed after fixes. Includes
  TV/phone/test/docs stability, shared source, public assets, native contract,
  configuration/ignore/env invalidation, real import coverage, symlink isolation,
  cold/warm execution and SHA-256 output restoration. Reports live under `.turbo`.
- `DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet'
  npm run check -- --summarize`: first exit 134 from the existing random-port
  fixture collision recorded in #30; retry exit 0, eight tasks successful,
  281 unit, 242 browser, 60 Direct browser, 1084 native HTTP and 37 policy checks.
  Existing expected-failure resume reproductions in this base branch remain;
  the completed resume repair is in its separate branch. No TV was contacted.
- `npm run build` and `npm run build:phone`: exit 0; all three underlying
  types/bundle tasks hit cache.
- `npm run check:turbo -- --warm` deliberately rejected stale lint cache after
  verifier edits (exit 1), confirming the audit requires warm inputs.
- Final `npx turbo run check:types lint check:format test build:web bundle:phone
  --summarize`: exit 0, all six tasks successful, 281 unit tests passed.
  Subsequent `npm run check:turbo -- --warm`: exit 0, actual cache hits for all
  six cacheable tasks (not just a dry-run prediction).
- `npx prettier --check scripts/check-turbo.mjs turbo.json
  .github/workflows/quality.yml`: exit 0. `git diff --check`: exit 0.

Focused review found and resolved missing format-ignore input, unsafe snapshot
symlinks and incomplete outside-`src` import auditing. No hosted CI or physical
acceptance is claimed; hosted verification remains #29.
