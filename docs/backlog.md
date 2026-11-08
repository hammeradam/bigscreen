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
