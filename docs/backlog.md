# Open backlog

Single ordered list of work that is written down but not implemented, as of
2026-11-05. Sources: [phone ideas](direct-phone-ideas.md),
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

| # | Task | Effort | Track | Source |
| --- | --- | --- | --- | --- |
| 1 | Verify TV volume and power on the QE65S90F | S | Device acceptance | Phone ideas |
| 2 | Measure catalog navigation on the TV and add a row window if needed | S–M | Engineering | Plan Task 11 follow-up |
| 3 | Push instead of polling | M–L | Phone | Phone ideas |
| 4 | Refresh LAN addresses on interface or DHCP changes | S | Engineering | Review, deferred |
| 5 | Details selected-season snapshot for recommendation/web-player Back | S–M | Engineering | Review, deferred |
| 6 | HTTPS and secure context | L | Phone | Phone ideas |
| 7 | Phone-side library and queue | L | Phone | Phone ideas |
| 8 | Multi-phone / family remotes | L | Phone | Phone ideas |
| 9 | TV screen preview | L (low) | Phone | Phone ideas |
| 10 | Find the intermittent freeze root cause | Investigation | Reliability | Device validation |
| 11 | Validate other Samsung models and emulators | Deferred | Compatibility | Device validation |
| 12 | TV design iteration (in progress) | M | Design | [Design record](reviews/2026-11-05-design-iteration.md) |

## Details and done-when

### 1. Verify TV volume and power

The native host now exposes protocol version 7 `volume` (`up`/`down`/`mute`) and
`power` (`off`) commands, prefers the media audio stream, emulates mute with the
last audible level, declares `http://tizen.org/privilege/volume.set`, and reports
platform failures to the phone. Desktop and native tests use a fake device.

On the QE65S90F, record the build ID and check: volume up/down/mute changes the
TV's own audio in app and provider mode; mute survives a volume change; the
level shown on the phone tracks the TV; **Turn off TV** prompts, powers the set
off, and a refused or unsupported power call shows a readable error without
killing the host. Model-specific behavior and any platform-reserved power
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

### 3. Push instead of polling

Stream state and acknowledgements over a long-lived connection instead of
polling every 800 ms. `EventSource` cannot send an `Authorization` header and
tokens are kept out of URLs, so use authenticated `fetch` streaming or a
WebSocket subprotocol. Include reconnect/backpressure handling, host lifetime
and cleanup, and a security review.

### 4. LAN address refresh

The host snapshots LAN addresses at startup. Re-enumerate interfaces when the
address changes so a pairing QR or reconnect does not point at a stale address
after DHCP renewal or an interface change.

### 5. Details selected-season snapshot

Add a Details selected-season snapshot so recommendation and web-player Back
return to the season the user was looking at.

### 6. HTTPS and secure context

Serve the phone UI over TLS with a trustable certificate: generate it on the TV,
put its fingerprint in the QR, and provide a one-time trust step. This is the
gate for PWA install, wake lock, clipboard and microphone access. Certificate
trust is awkward on iOS and Android, so device testing is mandatory.

### 7. Phone-side library and queue

Show My List and Continue Watching on the phone and cast from them, using
read-only library endpoints and the existing open-title command. Keep the host as
the single source of truth.

### 8. Multi-phone / family remotes

Replace the single `RemoteSession` with a token-keyed registry, list connected
devices on the TV, and define per-role command permissions. This is a broad host
refactor with new security surface.

### 9. TV screen preview

A small live thumbnail of the TV screen on the phone, captured from the native
host or WebView and streamed over the existing transport. Privacy, CPU/battery,
bandwidth and platform capture restrictions apply. Low priority.

### 10. Freeze root cause

Recovered journals end without a managed exception or lifecycle event, so the
termination mechanism is still unknown. Capture `/tv/diagnostics` while a freeze
is present, compare native-tick and app-heartbeat staleness, and keep the
callback-free evaluation path. This is an investigation, not a scheduled build.

### 11. Other Samsung models and emulators

The app is validated on a QE65S90F running Tizen 9.0. Other models, Tizen
versions and emulators need their own package, signing and acceptance pass.

### 12. TV design iteration

Improve discovery hierarchy, title details, focus/selection clarity, supporting-text contrast and settings layout using the existing proportional TV canvas. Inspect rendered screens, run relevant browser checks plus type/lint/build checks, and record evidence in the design record. Physical-TV and provider acceptance require user sign-off.

## Not on this list

Decided 2026-11-02 as won't-do: one-handed/larger layouts, a custom dictation
button, a clipboard button, and a standalone PWA story (it unlocks with HTTPS,
item 6). Provider stream extraction is also out of scope by design; see
[providers](providers.md).

Scope limits that are not tasks: adaptive streaming, DRM, Samsung AVPlay, track
enumeration, seeking thumbnails, multiple profiles, offline images/streams,
cross-device sync and provider timestamp sync.

Task 0 (packaged library baseline) is closed: the WGT edition and its Chrome 76
host were removed on 2026-11-01, and the packaged Direct app has run on the
target TV since. See the
[library compatibility record](reviews/library-compatibility.md).
