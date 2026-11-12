# VidLink native handoff implementation

User approved continuing implementation after the [feasibility investigation](../../reviews/2026-11-08-vidlink-stream-investigation.md).

Design: capture the actually requested VidLink DASH MPD and SRT tracks in its
provider document, then return through the existing one-shot launch/generation
bridge. Keep a distinct DASH transport and VidLink provider identity. Register
only supported static, unencrypted, bounded MPDs with a native in-memory relay;
rewrite supported resource templates to opaque session routes. Public CDN hosts,
DNS pinning, no redirects, request bounds and shutdown cancellation prevent the
relay becoming an arbitrary fetch endpoint. Browser app requests remain subject
to the existing loopback/trusted-app source validation. No credentials enter
phone data or diagnostics. Expiry/new launch/disposal releases relay state.
The player uses bundled dash.js and rejects unsupported video codecs explicitly
rather than silently accepting audio-only playback. Preserve web fallback,
resume/progress, subtitles default Off and current VidSrc behavior. No TV install
or launch is included; physical HEVC/audio/quality acceptance stays open.

Implementation in the existing checkout preserves earlier uncommitted work.
Backlog item 15 is the single ordered open work entry.

Interfaces: `DashRelay.Register(xml, base, launchId)` returns registration with
`Path` and `Codecs`; `Clear()` cancels old resources; `Handle(context, shutdown)`
serves `/tv/stream/…` after server source validation. RemoteServer exposes
`StreamRelay`; HostController accepts optional `streamRelay` after `clock`.
Bridge payload: `{launchId, transport:'dash', provider:'vidlink', dash:{url,codecs}, subtitles}`.
Saved stream target includes provider; absent means legacy VidSrc. Source adds
`dash?:{url,codecs}` and `captureProvider?:'vidsrc'|'vidlink'`.

Work status:
- Relay and hostile-input tests: complete. `npm run test:native` passed 954 HTTP integration and 37 policy checks. Actual captured MPD registered; live relay returned HTTP 200 for video/audio init (3312/765 bytes) and first media fragments (33951/47499 bytes).
- Provider capture/SRT conversion and host binding: complete. Focused `vidlink-capture.spec.ts` passed 2 tests. The live production script captured the 78,862-character MPD and 11 converted WebVTT languages. A follow-up RED→GREEN regression covers real empty track `src` attributes by reading caption metadata from the observed same-origin source response. Native host cases passed after RED for missing VidLink cover and malformed generation handling.
- App DASH playback/return/fallback and regression coverage: complete. Types/lint and 235 unit tests passed; 9 focused provider/handoff browser tests passed, including real dash.js request/retry and trusted-app header RED→GREEN.
- Final integration checks: complete. Fresh `npm run check` exited 0: types/lint/format/builds, 235 unit tests, 169 browser tests, 58 Direct-host tests, 956 HTTP integration checks and 37 native policy checks passed. `npm run build:direct` produced the development TPK with zero Tizen compile warnings/errors and no TV contact. Initial Direct-suite failures passed the isolated rerun and clean full rerun; no phone code was changed. Independent review reported no actionable findings. Physical decoding remains pending.

Verification: fail new focused regressions first, then targeted green runs;
finish with `npm run check` and `git diff --check`. Evidence is recorded alongside
completed work. Reject unsupported manifest structures rather than widening
network permissions. No physical/provider check may be marked passed without
explicit user sign-off.
