# Playback provider and outcome diagnostics — 2026-11-08

The user authorized this change after the TV journal could show a provider-to-app
transition but could not identify VidLink/DASH versus VidSrc/HLS. The new
`/tv/diagnostics.current.playback` section keeps a separate bounded transition
history and latest source/outcome snapshot. Existing key/navigation events no
longer overwrite the only evidence about a completed handoff.

The implementation is built for the existing Direct native host and app player.
No current-TV installation, launch or interruption is included in this change.
The running TV will expose these new fields only after the update is installed.

## What is recorded

`latest` and `history` contain timestamp, native attempt number and generation,
controlled provider (`vidlink`, `vidsrc`, `cinezo`), transport (`dash`, `hls`, `web`),
stage and, when observed, position/duration, width/height and frame counters.
The error category is one of a small native allowlist. Provider and transport
come from the native launch and validated capture; app-supplied provider names
are never trusted. Launch IDs, source URLs, tokens, cookies, subtitle/page text
and raw errors are excluded from the persisted record.

Stages distinguish capture requested, validated capture, app claim, loading,
playing without video evidence, video dimensions with no counter, presented
frames, decoded frames, pause/end, failure and release. Explicit provider web
launches record the `web` transport. Capture rejection/timeout and provider-page
errors have separate stages. A delivered claim is not successful video playback.

The app observes playing/pause/loadeddata/resize/end/error plus a five-second
sample while a captured player is mounted. `decodedFrames` comes only from the
WebView's decoded-frame API when available. `presentedFrames` is total frames
minus dropped frames from VideoPlaybackQuality. Missing counters stay null;
an advancing audio-only timeline never becomes `VideoDecoded`. Neither API
certifies human-visible picture or audible sound acceptance on the TV.

The native host accepts telemetry only from an active trusted app document,
after a one-shot claim, for the current launch. Malformed fields, out-of-range
metrics, stale launches and unrecognized states/errors are dropped. New launches
reset attribution. Player exit still releases media normally.

Playback history retains at most 32 transitions independently from the existing
32-event navigation ring. Repeated samples update `latest` without filling
history; stage or resolution changes produce transitions. Release and other
lifecycle records retain the last metrics for the same attempt with a separate
`metricsAt` observation timestamp. This preserves final counters after playback
without presenting the release timestamp as a fresh measurement. The existing
bounded journal writes and reloads this evidence across an app restart.

## Reading a result

Read GET `/tv/diagnostics` with `X-CineSphere-TV: 1` over the existing loopback
forward. `current.playback.latest` gives the newest outcome;
`current.playback.history` retains the capture/claim/frame evidence. A restarted
app keeps the prior run under `previous.playback`. Source tags use the fixed
strings above, and stage names are the native enum names such as `Captured`,
`Claimed`, `PlayingNoVideo`, `VideoFramesPresented`, `VideoDecoded` and `Released`.

For example, `provider: vidlink`, `transport: dash`, followed by `Captured` and
`Claimed` identifies VidLink's native DASH handoff. `VideoDecoded` with positive
dimensions and an increasing decoded counter supplies playback evidence.
`PlayingNoVideo` supplies no picture proof. `web` identifies the external
provider page rather than the app stream player. Physical acceptance still
requires explicit user confirmation.

## TV log check and installation — 2026-11-08

Asked what provider the last play used, read-only SDB inspection found
QE65S90FATXXH connected. A temporary localhost 19376 forward to port 9376
returned HTTP 200 from `/tv/build`, `/tv/status`, `/tv/diagnostics` and
`/tv/provider-progress` with the trusted-TV header. The installed build was
still `4bd339c3f86a5717`, which predates this update, so the journal has no
`playback` section and cannot name the provider or transport.

The retained current journal contains 32 events. It records `ProviderOpen` at
21:08:43.759 UTC (generation 12), `PageLoaded` at 21:08:49.679 and
`ReturnToApp` at 21:08:51.313 (generation 13), with no provider-page error and
no later Back key. The newest progress entry is `movie:1596275`, 0 s of
6162.2 s, updated at 21:08:49.788 UTC; the entry has no provider field. The
handoff therefore opened and returned, but the old journal cannot distinguish
VidLink/DASH from VidSrc/HLS or prove that the app player decoded video.
`sdb dlog -d` again returned zero bytes.

The user's earlier install request was then completed: the previous signed
package was preserved under `artifacts/rollback/`, the new development package
was signed with the `bigscreen` profile, its embedded manifest was verified as
`298c3eb216b978b9`, and `tizen install -n
artifacts/tv-update/CineSphere-Direct-0.1.0-signed.tpk -t QE65S90FATXXH`
exited 0 with `Tizen application is successfully installed.` It was installed
without launching, so the old app session stopped and `/tv/build` no longer
answered.

The update was then launched with `tizen run -p org.cinesphere.direct -t
QE65S90FATXXH` (exit 0). `/tv/build` returned `298c3eb216b978b9`, and
`/tv/diagnostics.current.playback` was present. A live playback attempt at
21:23:29.653 UTC reported `provider: vidlink`, `transport: dash`, stage
`CaptureRequested`; an earlier attempt at 21:23:05.442 UTC reported the same
source and stage. No `Captured`, `Claimed` or frame stage had been recorded at
inspection time. The source identity is therefore now recorded, but this
attempt does not yet prove a completed capture or decoded video. Physical
source/frame acceptance remains pending explicit user confirmation.

## Verification

Final verification:

- `npm run check` exited 0: type checking, lint, formatting, app/phone builds,
  237 unit tests (44 files), 169 browser tests, 58 Direct-host tests,
  972 native HTTP integration checks and 37 native policy/bounds checks passed.
  Full output: `/tmp/bigscreen-playback-diagnostics-check-final.log`.
- `npm run build:direct` exited 0, rerunning 972 HTTP integration checks and
  building the actual Tizen target with zero compile warnings/errors. It produced
  `artifacts/CineSphere-Direct-0.1.0-dev.tpk` with a default development signature.
  No TV was contacted. Output: `/tmp/bigscreen-playback-diagnostics-build.log`.
- `git diff --check` exited 0.

Additional evidence:

- Missing native diagnostic types/journal method and missing JS observer first
  failed their new tests. Focused JS tests then passed 2/2.
- `npx playwright test tests/browser/stream-handoff.spec.ts` exited 0: 5 tests,
  including real DASH unsupported-codec reporting with no raw source/error text.
- Independent review found one issue: release discarded the latest metrics.
  The added regression failed on that behavior, then passed after preserving
  metrics and their original observation time across lifecycle records.
- `npm run test:native` exited 0: 972 HTTP integration checks and 37 native
  policy/bounds checks. Covers source/transport binding, ignored stale/unclaimed
  and malformed data, separated frame evidence, privacy, history bounds,
  navigation rollover, persistence and final release metrics. The existing
  NetworkDeviceControls.cs:93 nullable warning remains.
- The initial `npm run check` passed types/lint/format, 237 unit tests,
  169 browser tests and all 58 Direct-host tests before stopping at the newly
  added release regression. The fresh final run passed every stage afterward.

No provider/device check is marked passed by these automated tests. The update
is now installed but not launched; a monitored playback is still needed to
answer the provider question on the physical device.
