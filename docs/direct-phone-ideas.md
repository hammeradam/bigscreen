# CineSphere Direct phone companion: possible additions

Ideas reviewed 2026-11-02. This is a backlog, not committed scope and not an
approved design. Effort is a rough size for one experienced builder: **S** hours,
**M** a few days, **L** a week or more.

Implemented 2026-11-02: hold-to-repeat, playback scrubber, pad gestures,
haptics, hidden-tab polling and connection quality, now-playing card and Next
episode. Implemented 2026-11-05: live typing and field navigation, TV volume
and power controls (TV verification pending), and push state updates with a
polling fallback. Implemented 2026-11-07: an in-app QR scanner that reads the
TV's pairing code from a photo taken with the phone's native camera.

Context: [Direct phone controls](direct-phone.md).

## What the phone can do today

- Pair by QR plus a six-digit code confirmed on the TV, then disconnect or
  reconnect from either side. If the remote is already open, **Scan TV code**
  reads the TV's QR from a photo taken with the phone's native camera.
- Send arrows, OK and Back; use a button D-pad or a swipe touchpad.
- Type into the selected TV field as you type, move between fields and submit;
  masked secret fields stay one-way.
- Control native playback: play, pause, relative seek, absolute position
  scrubbing, mute.
- Adjust the TV's own volume and mute, and turn the TV off after a second
  confirmation.
- In provider cursor mode, drag a proportional touchpad and click.
- See a now-playing card with poster, title and season/episode, and start the
  next episode during native or provider playback.

## Constraints to keep in mind

- `/api/state` exposes only title, focusable text fields, playback
  (`playing`, `time`, `duration`, `muted`) and the now-playing display fields
  (`nowPlaying`: title, poster, type, season, episode, episode title,
  `hasNext`). Field values are never sent back.
- `RemoteProtocol.ValidateCommand` accepts a narrow command set: six keys,
  mouse click, pointer deltas and `next` in provider mode; the same keys plus
  play/pause/mute, relative seek up to 60 seconds, absolute `position` up to
  86400 seconds, whole-field `text`, live `insert`/`backspace`, `field`
  navigation and `submit`, `next`, and a validated `cast` command (action,
  title type, numeric id, optional season/episode) in app mode.
  A new command means a protocol version bump and host validation. Protocol
  version 3 adds the absolute `position` command; version 4 adds `cast`;
  version 5 adds `next`; version 6 adds live input, field navigation and
  submit; version 7 adds device `volume` and `power` commands, accepted in both
  modes; version 8 adds the remembered-phone list and per-phone revocation.
- The phone opens an authenticated `text/event-stream` connection to
  `/api/events` and receives a full state snapshot whenever it changes. The host
  sends a `ping` after 15 idle seconds and a `revoked` event when the phone is
  forgotten. A host or mock without the stream falls back to polling
  `/api/state` every 800 ms while connected and 2.5 s while disconnected.
  Commands are still queued in the page (8 deep) and in the host, and command
  acknowledgements still use `POST /api/command`.
- Transport is unencrypted local HTTP, restricted to trusted Wi-Fi. The page is
  served from the TV, not from a public origin. A live browser camera stream
  needs a secure context, so the in-app scanner uses the native camera through
  a file input and decodes the captured photo instead.
- Up to eight phones are remembered. Each pairing lasts 30 days after that
  phone's last use and reconnects silently across tab closes and TV app
  restarts; the phone can forget its own pairing and the TV can forget any
  phone. TV Settings lists offline phones too. Hiding the app keeps every
  pairing but rejects pending pairing and discards unsent actions.
- Each added command needs host integration coverage in
  `native/direct-tests` and, where visible, a phone test in
  `tests/direct/phone.spec.ts`.

## Summary

| Idea | Tier | Effort | Main dependency |
| --- | --- | --- | --- |
| Hold-to-repeat on arrows | Implemented | S–M | Host repeat semantics |
| Playback scrubber | Implemented | S–M | Absolute-seek command |
| Pad gestures | Implemented | M | Gesture disambiguation |
| Haptics | Implemented | S | Android-only support |
| One-handed / larger layouts | Won't do | — | — |
| Pause polling when hidden + quality indicator | Implemented | S | None |
| Browse and cast from the phone | Implemented | L | Catalog endpoint + cast command |
| Now-playing card and Next episode | Implemented | M | Richer state + next command |
| Live typing and field navigation | Implemented | M | Insert/backspace + field commands |
| Persistent pairing / auto-reconnect | Implemented | M–L | 30-day sliding token |
| In-app QR camera scanner | Implemented | S | Native camera via file capture + jsQR |
| Tracks, speed and sleep timer | Won't do | — | Not needed (decided 2026-11-02) |
| Push instead of polling | Implemented | M–L | Auth-safe streaming |
| HTTPS and secure context | Bigger | L | Certificate trust UX |
| Volume and power | Implemented | M | Tizen platform APIs |
| Multi-phone / family remotes | Implemented | L | Session registry |
| Phone-side library and queue | Bigger | L | Depends on browse/cast |
| TV screen preview | Bigger | L | Capture and streaming |

## Quick wins

### Hold-to-repeat on arrows

**Status:** implemented 2026-11-02.

**What:** pressing and holding an arrow repeats movement instead of requiring
one tap per step. **Why:** scrolling a long shelf or nudging a provider cursor
over a large distance is tedious on the phone. **How:** replace the D-pad click
handlers and the pad's step logic with pointer-down timers that send repeated
key commands at a fixed interval. Matching the TV's native hold ramp would need
either a repeat/hold command or accepted precision-only repeats; the shipped
implementation uses fixed-rate repeats. **Effort:** S–M. **Risks:** the 8-deep
page queue can fill if repeats outrun the network; keep one repeat in flight.

### Playback scrubber

**Status:** implemented 2026-11-02.

**What:** a draggable timeline with elapsed and remaining time. **Why:** ±10 s
buttons are poor for resuming halfway through a film. **How:** `/api/state`
already reports `time` and `duration`, so the phone can render a range input.
Add an absolute-position command (seconds or fraction), validate it as finite
and non-negative in `RemoteProtocol.ValidateCommand`, and apply it in
`applyRemoteCommand` or the native host. Throttle `input` events. **Effort:**
S–M. **Risks:** the protocol currently allows only relative deltas up to 60 s;
the TV and phone must agree on rounding and on a missing/unknown duration.

### Pad gestures

**Status:** implemented 2026-11-02.

**What:** edge swipe for Back, two-finger horizontal for seek, two-finger tap
for play/pause. **Why:** the single large surface makes one-handed use practical.
**How:** extend the unified `#touch-surface` pointer handlers with pointer-count
and start-edge checks. Map to existing commands: `Escape`, relative `seek`,
`play`/`pause`. Keep the existing tap-for-OK and drag-for-cursor behavior
unchanged. **Effort:** M. **Risks:** ambiguous starts (edge vs. pad center) and
two-finger tracking need Playwright coverage; avoid stealing gestures in
provider cursor mode, where precise small movements are normal.

### Haptics

**Status:** implemented 2026-11-02.

**What:** a short vibration on key presses, pad taps and clicks. **Why:** makes
the flat glass remote feel responsive. **How:** feature-detect
`navigator.vibrate` and call it from the same places commands are dispatched.
**Effort:** S. **Risks:** iOS Safari ignores the API; do not rely on it for
confirmation.

### Pause polling when hidden + quality indicator

**Status:** implemented 2026-11-02.

**What:** stop polling while the phone tab is in the background, and show a
connection/latency dot. **Why:** saves battery and makes a weak link visible
before a command silently fails. **How:** listen for `visibilitychange`, clear
and restart `stateTimer`; measure round-trip time around `/api/state`. The host
already avoids dispatch when the device reports not visible. **Effort:** S.
**Risks:** resuming must refresh immediately rather than waiting for the next
interval.

## Medium

### Browse and cast from the phone

**Status:** implemented 2026-11-02. App-mode casting only; the phone shows a
notice while a provider is open. Shows resume the in-progress or next unwatched
episode from TV progress; the phone only displays watched marks.

**What:** search and browse the catalog on the phone, then start a title on the
TV. **Why:** this is the biggest usability gain. The phone keyboard vastly beats
the TV on-screen keyboard, and the companion becomes useful before playback.
**How:** add a read-only catalog endpoint that proxies TMDB through the TV's
stored token and returns only display fields; never send the token itself. Add a
validated "open title" command, or reuse the existing launch-token pattern used
by `/tv/provider` so the app resolves a short-lived selection instead of
accepting arbitrary IDs. Build a phone search/results/details flow with a Cast
button. **Effort:** L. **Risks:** rate limiting and cache behavior on the host;
keeping secret fields and credentials out of responses; stale selections when
the TV changes screens.

### Now-playing card and Next episode

**Status:** implemented 2026-11-02. The card shows poster, title,
season/episode and progress during native and provider playback. Protocol
version 5 adds a `next` command accepted in both modes. Native playback uses
the saved next-episode source. In provider playback the app publishes display
metadata before launching VidSrc, and Next briefly returns the TV to the app to
resolve the episode and reopen VidSrc for it; that brief app screen is the
accepted cost of chaining episodes without a second WebView.

**What:** show poster, title, season/episode and progress on the phone, with a
Next episode action during series playback. **Why:** the phone currently shows
only a title and a time readout; Next episode saves reaching for the TV remote.
**How:** extend `/api/state` with public metadata and a `hasNext` flag, then wire
a `next` command to the existing next-episode logic. **Effort:** M. **Risks:**
do not widen the state payload with anything sensitive; keep the state diffing
in `sameStatus` in `src/features/phone/controller.ts` in step, or polls will
churn the UI.

### Live typing and field navigation

**Status:** implemented 2026-11-05. The phone sends coalesced `insert` and
`backspace` commands for the active field, `field` commands for previous/next or
direct focus and a `submit` command for Enter; whole-value `text` remains as a
recovery fallback. Masked fields stay one-way and protocol version 6 carries the
new limits.

### Persistent pairing / auto-reconnect

**Status:** implemented 2026-11-02 (30-day sliding expiry; silent reconnect;
Forget on both devices; no token rotation or multi-device registry).

**What:** remember a phone across tab closes and app restarts, with an explicit
Forget/Revoke action. **Why:** pairing again after every break in use is the
sharpest friction in the current flow. **How:** move the token from
`sessionStorage` to a durable store with an expiry, let the host keep an approved
session across a hide/return when the user opted in, and expose revocation on
both devices. **Effort:** M–L. **Risks:** this changes a deliberate security
property ("hiding revokes pairing"); requires a security review, token rotation,
and clear UI about what is remembered.

### Tracks, speed and sleep timer

**Status:** won't do (decided 2026-11-02; not needed).

**What:** subtitle and audio-track selection, playback speed, and a
pause-after timer. **Why:** these are normal living-room controls missing from
the companion. **How:** the sleep timer can be local to the phone (send pause
when it fires). Tracks and speed need the web player to enumerate tracks and
accept commands; the README currently notes track enumeration is not implemented
and only one optional external subtitle track exists. **Effort:** M–L.
**Risks:** provider playback owns its own UI, so these controls can only apply
to the native player; keep them hidden otherwise.

### Push instead of polling

**Status:** implemented 2026-11-05. The host exposes `GET /api/events`, an
SSE-style stream authenticated by the same `Authorization` header as the other
API calls; the token never enters the URL. Each `state` event carries a full
snapshot, so a slow client applies backpressure and always resumes from the
newest state instead of replaying stale diffs. The host sends a `ping` after 15
idle seconds and `revoked` when the phone is forgotten or replaced. The phone
reconnects with exponential backoff, stops the stream while its tab is hidden,
and falls back to the existing polling loop when the host or a test mock has no
stream endpoint. Commands and their acknowledgements remain POST requests.

**What:** stream state changes over a long-lived connection instead of polling
every 800 ms. **Why:** lower latency, fewer requests, better battery, and a
natural base for progress updates. **How:** authenticated `fetch` streaming
rather than `EventSource`, which cannot set an `Authorization` header and would
put the token in a URL. **Effort:** M–L. **Risks:** reconnect/backpressure
loops, host lifetime and cleanup, and a security review of the new endpoint.

## Bigger

### HTTPS and secure context

**What:** serve the phone UI over TLS with a trustable certificate. **Why:** it
closes the documented unencrypted-LAN risk and is the gate for several browser
APIs: PWA install, screen wake lock, clipboard and microphone access. **How:**
generate a certificate on the TV, let the QR carry its fingerprint, and provide
a one-time trust step; implement TLS on the host (the current `HttpListener`
may need a `TcpListener`/TLS wrapper on Tizen). **Effort:** L. **Risks:**
certificate trust is awkward on iOS and Android; a failed trust step can strand
users; device-specific testing is mandatory. Do not assume platform support.

### Volume and power

**Status:** implemented 2026-11-05, physical TV verification pending. The native
host exposes `volume` (`up`/`down`/`mute`) and `power` (`off`) commands, tries
the media stream before the system stream, emulates mute with the last audible
level, and reports platform failures to the phone. Protocol version 7 carries the
commands and `/api/state` exposes the current volume and whether power is
available. Desktop/native tests use a fake device; the real audio and power
behavior, the `volume.set` privilege and model differences still need an
explicit TV sign-off. Power may be reserved by the platform.

### Multi-phone / family remotes

**Status:** implemented 2026-11-05. Up to eight equal full remotes, each with
its own token and sliding 30-day expiry. The TV lists every remembered phone,
including offline ones, and forgets them one at a time; the approved QR
challenge stays valid for its two-minute window so several phones can scan it.
Roles and browse-only phones remain out of scope.

**What:** allow more than one paired phone, optionally with roles such as full
control or browse-only. **Why:** a household usually has more than one phone.
**How:** a bounded phone registry inside `RemoteSession`, keyed by per-phone
token, with the shared queues and host revision unchanged.

### Phone-side library and queue

**What:** show My List and Continue Watching on the phone and cast from them.
**Why:** it makes the companion a browsing surface, not just a controller.
**How:** depends on the browse/cast endpoint work; add read-only library
endpoints and reuse the open-title command. **Effort:** L. **Risks:** duplicates
the TV app's persistence rules; keep a single source of truth on the host.

### TV screen preview

**What:** a small live thumbnail of the TV screen on the phone. **Why:** helps
when the TV is showing a provider page whose controls are ambiguous. **How:**
capture from the native host or WebView and stream frames over the existing
transport. **Effort:** L. **Risks:** privacy, CPU/battery cost, bandwidth on
Wi-Fi, and platform capture restrictions. Low priority.

## Won't do

- **One-handed / larger layouts** (decided 2026-11-02): optional control scale
  and a left- or right-handed arrangement, remembered per phone, with the D-pad
  grid and touch surface sized proportionally. The centered layout stays as-is.
- **A custom dictation button:** the phone's operating-system keyboard already
  offers dictation into the normal text input. A browser speech API would need
  a secure context and adds little over the existing keyboard.
- **A clipboard button:** long-press paste in the text input already works, and
  programmatic clipboard reads are secure-context gated.
- **A standalone PWA install story:** blocked on the HTTPS work above; treat it
  as an unlock, not a separate project.

## Remaining order

The quick wins, browse/cast, persistent pairing, now-playing, live typing,
volume/power, push and multi-phone items are implemented. The remaining ideas
are ordered, with effort and dependencies, in the [open backlog](backlog.md):

1. HTTPS and secure context.
2. Phone-side library and queue.
3. TV screen preview.

Every new command or state field needs: validation in
`RemoteProtocol.ValidateCommand`, host integration cases in `native/direct-tests`,
a browser/phone case in `tests/direct/phone.spec.ts`, and synchronized notes in
[Direct phone controls](direct-phone.md).
