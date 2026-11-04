# Open backlog

Single ordered list of work that is written down but not implemented, as of
2026-11-04. Sources: [phone ideas](direct-phone-ideas.md),
[improvement roadmap](improvement-roadmap.md),
[2026-11-01 code-quality review](reviews/2026-11-01-code-quality-review.md) and
[its plan](superpowers/plans/2026-11-01-code-quality-improvement.md), and
[device validation](reviews/2026-10-30-device-validation.md).

Effort is a rough size for one experienced builder: **S** hours, **M** a few
days, **L** a week or more. The physical checks that used to block this list
were signed off on 2026-11-04; see the
[device validation record](reviews/2026-10-30-device-validation.md#outstanding-physical-checks--signed-off-2026-11-04).

## Order

The order is: cheap measurements that remove an unknown, then release
confidence, then product work by user value, then the large or speculative
items.

| # | Task | Effort | Track | Source |
| --- | --- | --- | --- | --- |
| 1 | Measure long-session navigation and record the rendering decision | S | Engineering | Plan Task 11 |
| 2 | Finish release and acceptance tooling | M | Engineering | Plan Task 12 |
| 3 | Live typing and field navigation | M | Phone | Phone ideas |
| 4 | Volume and power | M | Phone | Phone ideas |
| 5 | Push instead of polling | M–L | Phone | Phone ideas |
| 6 | Refresh LAN addresses on interface or DHCP changes | S | Engineering | Review, deferred |
| 7 | Details selected-season snapshot for recommendation/web-player Back | S–M | Engineering | Review, deferred |
| 8 | HTTPS and secure context | L | Phone | Phone ideas |
| 9 | Phone-side library and queue | L | Phone | Phone ideas |
| 10 | Multi-phone / family remotes | L | Phone | Phone ideas |
| 11 | TV screen preview | L (low) | Phone | Phone ideas |
| 12 | Find the intermittent freeze root cause | Investigation | Reliability | Device validation |
| 13 | Validate other Samsung models and emulators | Deferred | Compatibility | Device validation |

## Details and done-when

### 1. Long-session navigation measurement

Record DOM count and remote-key latency for 1, 10 and 50 loaded pages at 1080p
and 4K, separating DOM handler time from native dispatch. Add tests for partial
final rows, one next-page request in flight, final-page stop, retry on the same
page and selection preservation. Proposed guardrails: **50 ms p95 DOM navigation**
and **90 rendered cards**. If either is exceeded, add a row window that preserves
logical focus IDs, metadata and scroll restoration; otherwise record the decision
to keep the simpler implementation. Verify navigation across window edges and
Back after opening a title outside the initial window.

### 2. Release and acceptance tooling

Add dry-run packaging checks with a fake CLI that records arguments: paths with
spaces, edition/profile/target selection, unsigned packages not mistaken for the
signed artifact, and failed checks stopping installation. Keep signing and
installation out of `check` and generic packaging. Generate the manifest from
actual sources and artifacts, verify the served bundle against the signed package
after launch, and keep the last working signed artifact until the new build is
accepted. Add a concise acceptance checklist (build ID, tested TV, observations,
rollback artifact) and update README/current docs to the real layout and command
names.

### 3. Live typing and field navigation

Type into the TV field as you type, with next/previous field and submit actions,
instead of replacing the whole value. Add an insert/edit-at-cursor text command
or coalesced per-keystroke events. Masked fields stay one-way; keep protocol text
limits and secret scrubbing intact.

### 4. Volume and power

Volume up/down/mute and TV power from the native host using Tizen audio/power
APIs, not the web app. Verify permissions and model differences on the TV; power
may be reserved by the platform.

### 5. Push instead of polling

Stream state and acknowledgements over a long-lived connection instead of
polling every 800 ms. `EventSource` cannot send an `Authorization` header and
tokens are kept out of URLs, so use authenticated `fetch` streaming or a
WebSocket subprotocol. Include reconnect/backpressure handling, host lifetime
and cleanup, and a security review.

### 6. LAN address refresh

The host snapshots LAN addresses at startup. Re-enumerate interfaces when the
address changes so a pairing QR or reconnect does not point at a stale address
after DHCP renewal or an interface change.

### 7. Details selected-season snapshot

Add a Details selected-season snapshot so recommendation and web-player Back
return to the season the user was looking at.

### 8. HTTPS and secure context

Serve the phone UI over TLS with a trustable certificate: generate it on the TV,
put its fingerprint in the QR, and provide a one-time trust step. This is the
gate for PWA install, wake lock, clipboard and microphone access. Certificate
trust is awkward on iOS and Android, so device testing is mandatory.

### 9. Phone-side library and queue

Show My List and Continue Watching on the phone and cast from them, using
read-only library endpoints and the existing open-title command. Keep the host as
the single source of truth.

### 10. Multi-phone / family remotes

Replace the single `RemoteSession` with a token-keyed registry, list connected
devices on the TV, and define per-role command permissions. This is a broad host
refactor with new security surface.

### 11. TV screen preview

A small live thumbnail of the TV screen on the phone, captured from the native
host or WebView and streamed over the existing transport. Privacy, CPU/battery,
bandwidth and platform capture restrictions apply. Low priority.

### 12. Freeze root cause

Recovered journals end without a managed exception or lifecycle event, so the
termination mechanism is still unknown. Capture `/tv/diagnostics` while a freeze
is present, compare native-tick and app-heartbeat staleness, and keep the
callback-free evaluation path. This is an investigation, not a scheduled build.

### 13. Other Samsung models and emulators

The app is validated on a QE65S90F running Tizen 9.0. Other models, Tizen
versions and emulators need their own package, signing and acceptance pass.

## Not on this list

Decided 2026-11-02 as won't-do: one-handed/larger layouts, a custom dictation
button, a clipboard button, and a standalone PWA story (it unlocks with HTTPS,
item 8). Provider stream extraction is also out of scope by design; see
[providers](providers.md).

Scope limits that are not tasks: adaptive streaming, DRM, Samsung AVPlay, track
enumeration, seeking thumbnails, multiple profiles, offline images/streams,
cross-device sync and provider timestamp sync.

Task 0 (packaged library baseline) is closed: the WGT edition and its Chrome 76
host were removed on 2026-11-01, and the packaged Direct app has run on the
target TV since. See the
[library compatibility record](reviews/library-compatibility.md).
