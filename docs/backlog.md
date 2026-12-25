# Open backlog

Single ordered list of work that is written down but not implemented, as of
2026-11-28. Sources: [phone ideas](direct-phone-ideas.md),
[improvement roadmap](improvement-roadmap.md),
[2026-11-01 code-quality review](reviews/2026-11-01-code-quality-review.md) and
[its plan](superpowers/plans/2026-11-01-code-quality-improvement.md), and
[device validation](reviews/2026-10-30-device-validation.md).

Effort is a rough size for one experienced builder: **S** hours, **M** a few
days, **L** a week or more. The physical checks that used to block this list
were signed off on 2026-11-04; see the
[device validation record](reviews/2026-10-30-device-validation.md#outstanding-physical-checks--signed-off-2026-11-04).

Completed implementation evidence is preserved in [completed work](completed-work.md).
The [public GitHub repository and automation setup](completed-work.md#public-github-repository-and-automation--2026-12-21)
resolves the missing-remote blocker for item 32.
The 2026-12-17 testing pass closed native fixture port collisions and the
duplicate-Save test race; see [verification evidence](completed-work.md#testing-strategy-runtime-and-reliability--2026-12-17).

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
| 23  | Validate credits Next episode, Skip intro, and intro dismissal on the TV | S | Playback acceptance | [Contextual action evidence](superpowers/plans/2026-11-14-contextual-playback-actions.md) and [dismissal evidence](completed-work.md#completed-skip-intro-dismissal--2026-12-05) |
| 24  | Validate redesigned subtitle selection and search on the TV | S | Playback acceptance | [Subtitle popup implementation](completed-work.md#completed-subtitle-popup--2026-12-09); TV acceptance pending |
| 25  | Validate volume changes leave playback controls hidden on the TV | S | Playback acceptance | [Implementation evidence](reviews/2026-11-14-volume-controls.md); not installed |
| 26  | Validate Continue Watching resume repair on the TV | S | Playback reliability | User report 2026-11-15 |
| 27  | Validate faster, smoother held seeking on the TV | S | Playback acceptance | [Implementation evidence](reviews/2026-11-15-fast-forward.md); not installed |
| 28  | Validate saved OpenSubtitles restore on the TV | S | Playback acceptance | [Implementation evidence](reviews/2026-11-15-opensubtitles-continue.md); real provider and account quota |
| 29 | Validate My List filters and removal recovery on the TV | S | Device acceptance | [Implementation evidence](reviews/2026-11-23-app-reliability.md) |
| 30 | Require actual seek confirmation before accepting playback progress | S | Playback reliability | [Follow-up investigation](reviews/2026-11-25-continue-watching-follow-up.md) |
| 31 | Validate Vidy overlapping-download repair on the TV | S | Playback reliability | [Implementation evidence](reviews/2026-11-25-vidy-429.md) |
| 32  | Verify hosted Quality timing, shard coverage and cache reuse | S | CI acceptance | Hosted verification pending |
| 33 | Explore Story So Far: a story companion bounded by confirmed viewing history | L | Product proposal | [Concept proposal](superpowers/specs/2026-11-23-story-so-far-proposal.md) |
| 34 | Triage dependency audit findings | S | Release maintenance | `npm ci` on 2026-12-05 reported five high and one critical finding; the 2026-12-17 install reports eight findings (one moderate, five high, two critical), confirmed again by `npm audit --json` on 2026-12-21. Identify affected dependency paths and resolve or document each finding. |
| 35 | Validate playback provider switching, quality, and source recovery on the TV | S | Playback acceptance | [Playback options](completed-work.md#completed-playback-options-popup--2026-12-09) · [Source picker](completed-work.md#completed-playback-source-picker--2026-12-09) |
| 36 | Implement the CineSphere visual overhaul | L | Design | [Proposed plan](superpowers/plans/2026-12-06-visual-overhaul.md) |
| 37 | Make cast members selectable and browse their filmographies | M | Catalog discovery | User request 2026-12-16; see details below. |
| 38 | Add collection progress and a next-unwatched shortcut | S | Catalog discovery | User request 2026-12-16; see details below. |
| 39 | Add an A quick watch shelf | S–M | Catalog discovery | User request 2026-12-16; see details below. |
| 40 | Add a trailer button to movie details | M | Catalog discovery | User request 2026-12-16; see details below. |
| 41 | Add More from this director shelves | M | Catalog discovery | User request 2026-12-16; see details below. |
| 42 | Preserve movie source and resume data across watched toggles | S | Library | December 14 review #4. After marking a Vidy movie watched then unwatched, Continue Watching must reopen Vidy at the saved position. |
| 43 | Keep a saved subtitle until its replacement loads | S | Playback | December 14 review #5. After a timeout or cancellation, reload must restore the previous file. Explicit Off must still clear it. |
| 44 | Give the playback-finished dialog sole control of focus | S | Playback | December 14 review #6. End playback with subtitles open and check that remote focus stays in the finished dialog after menu cleanup. |
| 45 | Discard stale phone input when the host revision changes | S | Phone | December 14 review #8. Simulate a reload in the same mode with queued keys, gestures and seeks. None may execute against the new revision. |
| 46 | Handle failures per command in a phone batch | S | Phone | December 14 review #9. A rejected show update must allow a still-valid Back command to run and report any unsafe commands skipped. |
| 47 | Confirm phone episode changes after a slow TV response | S | Phone | December 14 review #10. Delay the TV update beyond 500 ms and verify the phone shows the committed state or a bounded retry message. |
| 48 | Avoid decoding the whole library for every episode in a season | S | Library | December 14 review #11. Read affected keys or decode once. Verify a 24-episode update with 1,000 records and exact Undo. |
| 49 | Bound relay memory while clients are still reading | M | Playback | December 14 review #12. Include queued response bodies in the limit and measure retained payloads with slow consumers. |
| 50 | Reject stale packages when signing produces no output | S | Release | December 14 review #13. Leave a prior same-version package in place and verify that a no-output signer fails before deployment. Check the embedded build identity. |
| 51 | Reject unsupported reminder database versions before writing | S | Reminders | December 14 review #14. Open a newer SQLite fixture and verify its version and schema are unchanged. Test creation and supported migrations separately. |
| 52 | Wait for Home focus before dispatching the next phone key after Back | S | Phone | Reproduced on `e0593d2` in `phone-commands.spec.ts:149`. With motion enabled, ArrowDown still reaches Details. Verify that Back then Down focuses the first Home movie with and without the crossfade. |
| 53 | Investigate intermittent playback browser failures under load | S | Test reliability | The 2026-12-17 baseline had a DASH provider switch at 3s instead of the expected 4s (`audio-tracks.spec.ts`) and a Start Over click timeout (`vidy-resume.spec.ts`). Both passed in two final full runs. [Quality run 50874584224](https://github.com/hammeradam/bigscreen/actions/runs/50874584224) also recorded two provider launches where `stream-expiry.spec.ts` expected one for the playing scenario. Reproduce across repeated loaded runs, distinguish test timing from playback defects, and verify any fix without weakening the resume and single-launch contracts. 2026-12-21: fixed Direct stream-expiry recovery relaunching and cancelling its provider launch when a late progress save changed the resume position (`DirectCursorPlayer`), and the audio-tracks retry race where the test moved the video before the retry resume seek was confirmed; the Start Over timeout remains open. After merging latest main into PR #15, one run also timed out focusing Subtitles in the native audio picker test at line 359, then all 11 playback cases passed on rerun. If it recurs, capture the focused element and navigation state after ArrowDown. See the [testing evidence](completed-work.md#testing-strategy-runtime-and-reliability--2026-12-17) and [2026-12-21 playback reliability evidence](completed-work.md#playback-browser-reliability--2026-12-21). |
| 54 | Verify reusable Quality release gate and provenance attestation on GitHub | S | CI acceptance | Local implementation and unit checks completed 2026-12-25; see [reusable Quality release gate evidence](completed-work.md#reusable-quality-release-gate--2026-12-25) and [cached dependency and packaging evidence](completed-work.md#cached-quality-dependencies-and-release-packaging--2026-12-25). Quality run [51693156787](https://github.com/hammeradam/bigscreen/actions/runs/51693156787) passed with `node_modules` cache restores and parallel post-bundle jobs; Release packaging/attestation remains. Done when a Release run calls the reusable Quality workflow for the tag SHA, verifies the embedded clean build manifest, publishes checksummed assets, and a downloaded asset passes `gh attestation verify` and `sha256sum -c SHA256SUMS.txt`. |




Favicon improvement completed 2026-11-14 and removed from open work; see
[design and verification evidence](reviews/2026-11-14-favicon.md).

## Details and done-when

### 1. Verify phone controls and Continue Watching

Verify that a paired phone keeps its pairing when the host sleeps and reconnects
when the host wakes. Confirm on the physical TV and phone after installing an
updated build. The automated coverage is in the
[completed codebase remediation record](completed-work.md#codebase-quality-remediation).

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
navigation through settings, search and playback dialogs. On TV show details,
mark aired episodes watched, verify the focus ring clears the episode artwork
when Undo appears, then move focus back into the rail and undo the change.
See the [episode layout verification](completed-work.md#completed-tv-details-episode-layout--2026-12-05).

For the [2026-12-05 couch pass](reviews/2026-12-05-couch-remote.md), check Browse
episodes, Down from the selected season, spacing between episode cards and season
history, the single retry for a failed season request, and return to the same
episode after native playback and a failed stream. Also check Home's recovery
panel, Right from the Search keyboard to results, the focused full title at
larger text, and Details with missing metadata. Record the build ID and explicit
user sign-off. In native series playback, open Episodes and confirm the current
episode receives focus, Back returns to the same playback position, and
selecting another episode opens it with the current provider.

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
The [2026-12-05 couch pass](reviews/2026-12-05-couch-remote.md) added a
series shortcut and restored focus and scroll within the running TV app.
Direct's external-provider return reloads the WebView and currently
reconstructs Details and the playing season. Extend that return to restore
the initiating control, season and scroll, plus the originating Browse or
Search context after the next Back. Done when simulated Direct reloads prove
both Back steps and the user signs off on the TV with a live provider.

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
expiry and web fallback. Include a pause across the one-hour relay deadline
and verify [stream recovery](completed-work.md#direct-stream-expiry-recovery--2026-11-28)
resumes the same title at its last playback position. Record build ID and
explicit user sign-off. Desktop probes, generated packages and automated
tests do not close this item. Live playback investigations must start muted.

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

The December 14 review (#7) reproduced playback continuing behind the blocking
recovery dialog with a local HLS fixture and a simulated 401 response. Ensure a
fatal error cannot advance buffered playback behind that dialog and that retry
keeps the last confirmed position. The original TV response source is unknown.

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
user sign-off. With the remote, submit two searches, reopen Search with an
empty field, rerun one recent query, and confirm Clear recent searches removes
the list after relaunch.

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

### 24. Redesigned subtitle experience acceptance

Implementation completed and automatically verified 2026-11-14; see
[verification and screenshots](reviews/2026-11-14-subtitle-experience.md).
16 subtitle browser checks and 271 unit tests passed; types, lint, formatting,
production build and whitespace checks returned 0. The user explicitly
prohibited installation, so the installed build was not changed.

After a future authorized installation, verify popup placement and readability,
long-list remote focus, automatic lookup below the built-in tracks, automatic
refresh after language or setup changes, and Back returning to the subtitle
control. Try real OpenSubtitles downloads and errors, and confirm a failed
replacement preserves the working subtitles. With a downloaded track, adjust
timing in both directions while the video plays and confirm Reset restores the
original timing. Close with explicit TV/provider sign-off.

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
Before the acceptance run, verify the running build via the loopback
`/tv/build` endpoint. The 2026-11-25 attempt could not identify the installed
build. Close only with explicit user TV/provider sign-off.

2026-11-23: the follow-up repair for seek confirmation, retry initialization,
and Vidy fallback timestamps was integrated. On the updated TV build, verify
that a saved position survives startup and a playback retry, and that Start over
starts at zero. See [automated evidence](reviews/2026-11-22-resume-reliability-fix.md).

2026-11-25 live recurrence confirmed on build `9a24375215d09297` (`b7a9e41`).
A hidden provider startup sample can replace the saved position during library
bootstrap. The regression reproduced the overwrite and passes with persistence
disabled while the capture cover is visible. Phone telemetry and visible fallback
persistence passed in the same native test. Verify the new build on the TV with
a known Vidy resume position, Start over, and visible fallback. Keep this item
open until explicit user sign-off. See the
[live diagnostic and repair evidence](reviews/2026-11-25-continue-watching-follow-up.md#live-recurrence-after-the-november-25-deployment).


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

On a future updated TV build, check smooth movement, longer holds, release
accuracy, reversal and short taps with the physical remote. Confirm that the
thumb stays at the release target while playback buffers after a seek. See the
[snapback repair](completed-work.md#completed-seek-thumb-snapback-repair--2026-11-28).
Actual TV/provider acceptance remains pending explicit user sign-off.


### Continue Watching investigation — completed 2026-11-22

Autonomous investigation complete: two controlled browser reproductions show
unconfirmed resume seeks and retry initialization can lose the saved position;
source inspection also found Vidy's timestamp is not parsed by native fallback
resume enforcement. Runtime behavior unchanged. The targeted browser run exited 0
with 24 ordinary passes and 2 documented expected failures; 18 unit tests, types,
scoped lint/format and whitespace checks passed. Exact commands, limits and
recommended fixes are in [the investigation record](reviews/2026-11-22-continue-watching-investigation.md).
This investigation led to the resume reliability repair below. Physical
acceptance remains #26.

### Continue Watching implementation — completed 2026-11-23

Resume now confirms the saved seek before continuing to persist progress. Retry
restores the latest confirmed position. Native Vidy fallback reads the
provider's `progress` parameter. The previous expected failures are covered by
ordinary passing regressions. See [implementation and verification](reviews/2026-11-22-resume-reliability-fix.md).
Physical TV and provider acceptance remains open under #26.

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

Local-storage retry recovery completed 2026-11-23 and removed from open work;
see [regression and verification evidence](reviews/2026-11-23-app-reliability.md).

Catalog response-body interruption handling completed 2026-11-23 and removed
from open work; see [verification evidence](reviews/2026-11-23-app-reliability.md).

Direct transport body deadline and cancellation recovery completed 2026-11-23
and removed from open work; see [verification evidence](reviews/2026-11-23-app-reliability.md).

Request deadline compatibility for reminders and provider-progress import
completed 2026-11-23 and removed from open work; see
[verification evidence](reviews/2026-11-23-app-reliability.md).

My List media filters completed 2026-11-23 and removed from open work; see
[design and verification evidence](reviews/2026-11-23-app-reliability.md).

### 29. My List TV acceptance

On the QE65S90F, check remote selection of All titles, Movies and TV Shows;
confirm Back from details restores the filtered card and focus. Remove a title
in details, return to a filtered-empty or fully empty list, and confirm the
focused filter or Explore movies action works. Check normal and large text.
Record build ID and explicit user sign-off; desktop tests do not close this item.

My List Back-focus recovery after unsaving completed 2026-11-23 and removed from
open work; see [verification evidence](reviews/2026-11-23-app-reliability.md).

Readable TMDB verification-response failures completed 2026-11-23 and removed
from open work; see [verification evidence](reviews/2026-11-23-app-reliability.md).

Live phone stream request cleanup completed 2026-11-23 and removed from open
work; see [verification evidence](reviews/2026-11-23-app-reliability.md).

Phone event framing now accepts CRLF across network chunks. See the
[verification record](reviews/2026-11-23-app-reliability.md).

### 30. Require actual seek confirmation

The repaired helper can accept ordinary playback crossing a short resume target
after the seek is ignored. Add a regression that distinguishes an applied seek
from a clock crossing and verify progress stays protected while resume is pending.
See the [November 25 investigation](reviews/2026-11-25-continue-watching-follow-up.md).

### 31. Vidy playback 429 acceptance

Local relay repair and automated verification completed 2026-11-25; see
[implementation evidence](reviews/2026-11-25-vidy-429.md). Overlapping fragments
now wait within the existing deadline while retaining two active downloads.
No TV installation performed. After an authorized deployment, verify repeated
seeking and uninterrupted Vidy playback. Close only with explicit user sign-off.
TV diagnostics were unavailable, so the original incident's source is unconfirmed.

### 32. Hosted Quality timing, shard coverage and cache reuse

Local implementation is complete (see the completed follow-up record below).
The public remote is now
[hammeradam/bigscreen](https://github.com/hammeradam/bigscreen), created with
publishing authorization on 2026-12-21. The earlier missing-remote blocker is
resolved. Run Quality twice on the same commit.
Record both run URLs, successful first-run cache save, second-run restored key
and cacheable-task HIT statuses, and passing warm-audit reports in both
`turbo-cache-evidence` artifacts. Manual workflow dispatch is enabled. Local
cache verification does not close this hosted acceptance item. After the CI
parallelization lands, also record the elapsed time against Quality run
`50874584224`, all browser shard results, and the Chromium cache result. Verify
that a cold run produces the bundles and saves the `node_modules` cache, and
the second run restores it while reusing npm downloads, Chromium binaries and
Turbo results. Use the same commit for both manual runs.

2026-12-25: Quality run
[51693156787](https://github.com/hammeradam/bigscreen/actions/runs/51693156787)
passed in 3m21s on `553c6f6`, down from 3m34s. The `bundles` job saved
`node_modules` and every dependent job restored it in 9-14s instead of 28-43s
for `npm ci`. A second warm run on the same commit is still to be recorded.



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
  fixture collision recorded in #33; retry exit 0, eight tasks successful,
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
acceptance is claimed; hosted verification remains #32.

### 33. Story So Far — story companion proposal

2026-11-23: concept recorded at the user's request in the
[proposal](superpowers/specs/2026-11-23-story-so-far-proposal.md).
This is open product work, not an approved implementation design.

Use the phone companion to help viewers remember characters and story threads
without revealing events outside their confirmed viewing history. The larger
vision includes character relationships, who/why questions, bookmarked moments
and theories, and a shared catch-up boundary for someone who is behind.
First candidate scope: evidence-backed completed-episode catch-ups for a small
supported collection, with explicit abstention when evidence is insufficient.

Next: choose the supported collection, evidence source and curated versus
retrieval-assisted approach; settle privacy, provider and cost choices before
implementation. Highest episode number alone cannot establish what was seen;
skipped and incomplete episodes need explicit handling. Mid-episode answers
require timestamped evidence and reliable position information.

Done when the agreed scope is implemented and evaluated against confirmed
viewing boundaries, skipped/incomplete episodes, missing evidence and spoiler
attempts, with inspectable sources and clear unsupported-content behavior.
Any phone/TV/provider acceptance requires explicit user sign-off.

Recording complete: proposal and backlog diffs reviewed;
`git diff --check -- docs/backlog.md docs/superpowers/specs/2026-11-23-story-so-far-proposal.md`
exited 0. Documentation only; no application tests, builds or device checks run.

### 35. Playback options and source recovery acceptance

On an authorized TV build, open the top-right playback options with the remote
and verify focus, scrolling, and Back. Switch to a different provider after
seeking and confirm the same title resumes near the current position. Select a
manual quality and return to Auto on adaptive HLS and DASH streams. Confirm a
single-rendition stream explains that its quality is fixed. Force a capture or
playback failure and verify the source picker opens over CineSphere. Choose
another provider with the remote and confirm the same title or episode resumes
in the native player at the last confirmed position. Verify retry and Back.
After two providers fail in the same recovery sequence, confirm earlier
failures are labeled and focus starts on an untried source. Compare the
resolution reported in Playback options with the rendered video in Auto and
after a manual selection. Close with explicit TV and provider sign-off.

### 36. CineSphere visual overhaul

Plan recorded 2026-12-06. Begin with comparable fixture captures and a visual
direction review, then implement the overlay, interaction and styling changes
across TV, playback and phone. Done when the plan's visual and navigation
criteria, automated checks and explicit device sign-off are recorded. The
existing design iteration and acceptance items retain their own completion
conditions. The [overhaul plan](superpowers/plans/2026-12-06-visual-overhaul.md)
links six [phase briefs and their integration order](superpowers/plans/2026-12-06-visual-overhaul.md#delegation-and-integration).

2026-12-13: merged the documentation branch into main. Reviewed the staged
diff and ran `git diff --cached --check` with exit 0.

2026-12-14: The [TV Home pass](completed-work.md#tv-home-spotlight-and-continue-watching--2026-12-14)
covers the spotlight, selected page marker and resume cards. The wider
overhaul and physical acceptance remain open.

2026-12-15: The [Home artwork follow-up](completed-work.md#home-artwork-follow-up--2026-12-15)
restores the full spotlight and fills resume cards with landscape artwork.

The [featured title logo update](completed-work.md#featured-title-logos--2026-12-15)
keeps the spotlight title readable while artwork loads.

The [Details season action popup](completed-work.md#details-season-action-popup--2026-12-15)
moves bulk history controls beside the title actions and corrects certification borders.

The [season actions popover correction](completed-work.md#season-actions-popover--2026-12-15)
anchors the panel to the three-dot control.

The [season popover polish](completed-work.md#season-popover-polish--2026-12-15)
simplifies the menu rows, labels and focus treatment.

The [popover content width correction](completed-work.md#popover-content-width--2026-12-15)
removes the fixed panel width.

The [Details title logo update](completed-work.md#details-title-logos--2026-12-15)
shares Home's logo treatment with the Details heading.

The [artwork background color update](completed-work.md#artwork-background-colors--2026-12-15)
adds restrained title-specific tints on Home and Details.

The [card focus animation update](completed-work.md#card-focus-animation--2026-12-15)
adds restrained motion while preserving navigation geometry.

The [zoom-only focus correction](completed-work.md#zoom-only-focus-and-search-captions--2026-12-15)
removes card lift and restores search captions below artwork.

The [cleaner header update](completed-work.md#cleaner-header--2026-12-15)
centers navigation and simplifies the utility controls.

The [Details hierarchy update](completed-work.md#details-hierarchy--2026-12-15)
groups title facts, improves synopsis and credits, and brings season controls beside Episodes.

The [Details label and season selector correction](completed-work.md#details-labels-and-season-selector--2026-12-15)
simplifies the rating and lets season controls fill the available width.

The [smarter Continue Watching update](completed-work.md#smarter-continue-watching--2026-12-15)
adds episode names and a focused play cue while preserving saved progress.

The [title logo prefetch update](completed-work.md#title-logo-prefetch-and-stable-title-box--2026-12-16)
reserves the logo box, prefetches focused cards' logos and persists the logo
lookup. TV acceptance was signed off by the user on 2026-12-16 and archived
there.

The [episode badge fix](completed-work.md#episode-number-badge-clears-progress-bar--2026-12-16)
lifts the Details episode number above the progress bar.

The [catalog skeleton loading update](completed-work.md#catalog-skeleton-loading--2026-12-16)
reserves artwork and captions while Home, Browse, Search and episodes load.
Delayed-response, focus and error recovery checks passed at 1080p and 4K.
Physical TV acceptance remains part of the wider overhaul.

The loaded Details first-screen follow-up was repaired on 2026-12-17 by
compacting the title/logo reservation on pages without backdrops. Both 1080p
and 4K checks and the full pipeline pass; see the
[repair evidence](completed-work.md#details-first-screen-layout-repair--2026-12-17).

The [Home and Details crossfade](completed-work.md#home-and-details-crossfade--2026-12-16)
adds a 180ms native opacity transition, preserves focus and exact scroll, and
keeps immediate reduced-motion/older-Tizen navigation. All 58 targeted browser
checks passed; physical acceptance remains part of the wider overhaul.

The [Home/Details shared backdrop and logo
transition](completed-work.md#shared-homedetails-backdrop-layer-and-logo-transition--2026-12-16)
moves the matching composite spotlight backdrop layer (cover image + gradient)
and ready title logo into Details and back on the supported path, with aligned
`center 42%` focus. Automated checks passed; physical S90F acceptance remains
open.

The [Search discovery update](completed-work.md#search-discovery-and-remote-navigation--2026-12-16)
adds selectable trending titles before typing, compact recent searches and explicit
remote paths while preserving the existing expanded results and Details return.
All eight new checks passed at 1080p/4K with normal/large text. The wider
regression run passed 69 of 70 checks; only the documented loaded Details
first-screen assertion above failed. Physical acceptance remains open.

Home/Details TV transition performance remains open after the user's slow-motion
report. Real navigation captures measured 760–825ms at 1080p, with 315–330ms
before animation readiness and frame gaps over 100ms. Three rendering experiments
did not consistently resolve the stalls and were removed. User chose CSS
everywhere; the replacement is implemented, automatically verified and installed as `5fbf195a5a3a181b`. See the
[CSS completion evidence](completed-work.md#css-homedetails-motion-everywhere--2026-12-16)
and [earlier investigation](reviews/2026-12-16-tv-transition-performance.md).
Done when the chosen strategy passes navigation/focus/scroll checks and the user
explicitly signs off on the TV's motion. The previous installation is not
physical acceptance.

The [floating developer popover](completed-work.md#developer-popover-refinement--2026-12-17)
adds optional bottom-right access to persistent tint/accessibility switches and
expandable diagnostics. [Additional controls](completed-work.md#expanded-developer-controls--2026-12-17)
add debug overlays, transition control, catalog refresh, reset and copying.
Automated 1080p/4K checks passed; physical remote,
placement and readability acceptance remain part of this wider TV UI check.

Remaining original UI list items

- Personalized shelves with Because You Watched, Recently Added and Top Rated.

### 37. Selectable cast and filmographies

Make cast entries focusable and selectable. Retain TMDB person IDs and load a
person's movie and TV credits, showing a browsable, deduplicated filmography.
Done when selecting an actor opens their titles, selecting a title opens Details,
and Back restores the previous cast focus and scroll. Cover missing credits,
loading/retry, localization and TV remote navigation.

### 38. Collection progress and next unwatched

Show a summary such as “2 of 4 watched” next to the collection name, counting
all collection entries (including the current film) against local watch history.
Offer Next unwatched in release order, with undated/future titles handled
explicitly and no playback-availability claims. Done when counts update after
marking watched/unwatched and the shortcut opens the correct film; handle all
watched and no released unwatched titles.

### 39. A quick watch shelf

Use TMDB Discover runtime/rating filters to offer movies under 90 minutes,
excluding watched titles using local history. Choose a minimum vote threshold
to avoid ranking titles highly on very few ratings. Done when the shelf has
clear selection rules, deduplicated results, pagination/empty/retry handling,
and remote-accessible cards that open Details.

### 40. Movie trailers

Add a trailer action backed by TMDB video metadata, preferring official,
localized trailers with an English fallback. Hide the action when no supported
trailer exists. Done when selection, unavailable-video errors and return to
Details work; verify the chosen video host and playback approach on the
physical TV before claiming device acceptance.

### 41. More from this director

Retain director person IDs from movie credits and use their directing credits
to build a shelf such as “More from Denis Villeneuve”. Exclude the current film
and duplicates; handle multiple/missing directors explicitly. Done when cards
open the right movie, collection/recommendation rows remain distinct, and
loading, failure, localization and remote navigation are covered.

## Branch integration verification — 2026-11-25

- `npm ci` exited 0 with dependency warnings.
- `npm run check:turbo` exited 0 with 23 cache checks passed.
- `npx turbo run check:types lint check:format test build:web bundle:phone --summarize`
  exited 0 with six successful tasks and 349 unit tests passed.
- `npm run check:turbo -- --warm` exited 0 with all six cacheable tasks warm.
- `npm run check -- --summarize` with the local .NET 6 SDK exited 1 at
  browser verification as recorded in the
  [subtitle popup archive](completed-work.md#completed-subtitle-popup--2026-12-09).
  Native verification reported 1,120 Direct HTTP checks and 37 policy/bounds checks passed.
- `npm run test:direct` initially exited 1 because the Direct web server
  could not find `dotnet`. With `DOTNET_BIN` set to the local .NET 6 SDK,
  the retry exited 0 with all 62 tests passed.
- `git diff main --check` exited 0.
