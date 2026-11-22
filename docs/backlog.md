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
| 15  | Validate Vidy native playback on the TV | S | Playback acceptance | [Implementation evidence](reviews/2026-11-12-vidy-native.md) |
| 16  | Explore CineSphere Channels: a personal television network | L | Product proposal | User brainstorming request 2026-11-13 |



## Details and done-when

### 1. Verify phone controls and Continue Watching

2026-11-23: the [resume reliability repair](reviews/2026-11-22-resume-reliability-fix.md)
is implemented and automatically verified. On an updated build, verify saved
movie/episode resume, Start over, and Retry after a stream error (including near
the end). Confirm the intended position is actually reached and survives return.
No installation or physical/provider sign-off is included in the repair.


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
The development package is built, not installed or launched. After a separately
authorized TV signing/install session, explicitly validate picture/audio, highest
offered quality and sustained playback, remote/phone seek/pause, subtitles Off
and Hungarian timing when available, resume/start-over, Next, expiry and web
fallback. Record build ID and explicit user sign-off. Desktop probes, generated
packages and automated tests do not close this item. Live playback investigations
must start muted.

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


## Completed Continue Watching reliability repair — 2026-11-23

Seek confirmation, retry initialization and Vidy fallback timestamps are repaired.
The investigation's implementation item #29 from the shared checkout is complete.
Final isolated verification: `npm test` passed 253 tests; `npm run test:native`
passed 1016 integration and 37 policy checks; the targeted `npm run test:browser`
command passed 32 tests. `npm run check:types`, `npm run lint`,
`npm run check:format`, `npm run build` and whitespace checks exited 0.
See [exact verification and review evidence](reviews/2026-11-22-resume-reliability-fix.md)
and [completed implementation plan](superpowers/plans/2026-11-22-resume-reliability.md).
No TV installation performed; physical acceptance remains in #1 and #15.
