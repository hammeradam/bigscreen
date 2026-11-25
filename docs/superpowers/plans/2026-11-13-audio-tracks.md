# Native player audio-track selection

User requested support for sources with multiple audio tracks, 2026-11-13.

Scope: expose selectable tracks actually delivered to dash.js, hls.js or the
video element's native audioTracks API. Show a compact Audio icon only with two
or more selectable tracks; a single-column dialog names language, label and role,
marks the actual selected track, and supports remote selection/Back/restoration.
Selection must retain position and play/pause state; engine events determine
selection. Engine retry/source changes must dispose listeners and reset choices.
No cross-title cached track IDs, no audio preference persistence requested.

Findings: DASH relay preserves multiple audio AdaptationSets, lang attributes and
Role descriptors already. VidSrc capture excludes variants with AUDIO groups;
Vidy accepts one media playlist and rejects EXT-X-MEDIA/STREAM-INF. Supporting
provider HLS alternate-group capture is a separate manifest/capture expansion,
requiring live provider examples and bounded relay work; do not imply it works.
The selector still handles HLS rendition groups when an accepted source delivers
them to the engine. Single-track sources cannot gain translations from UI alone.
No claim that a particular current provider/title has multiple tracks was made.

Status: selector implementation complete — independent review finding resolved and automated verification finished. Open work remains
under docs/backlog.md #12, including HLS capture limitation/acceptance.

Implementation files:
- src/lib/audioTracks.ts: normalized view model and readable language/role labels.
- src/features/playback/streamAudio.ts: HLS/DASH/native bindings and cleanup.
- useStreamPlayback.ts: publish actual tracks/selection and guarded select action.
- Player.tsx/PlayerControls.tsx and AudioMenu.tsx: control, modal and chrome focus.
- tests/fixtures/multi-audio: tiny generated H264/AAC DASH/HLS test media (distinct
  synthetic tones, English/Hungarian metadata); no provider media or secrets.
- unit tests for naming; browser playback verifies real engine switching and
  remote picker, single-track hiding, subtitle/intro compatibility and retry.
- Add a native relay regression that audio adaptation sets/language survive
  rewrite. Run static/unit/build/browser/Direct/native checks and record results.

Tooling: FFmpeg downloaded through imageio-ffmpeg to a task-local /tmp directory
for fixture generation only; no product/package dependency changes.
Sources checked: https://dashif.org/dash.js/pages/usage/track-selection.html and
https://hlsjs.video-dev.org/api-docs/hls.js.hls.audiotracks; installed engine types
also checked (dash.js 5.3.0 and hls.js 1.4.12).

No TV deployment; actual provider availability, TV decoding/audio output and
physical remote switching require explicit user sign-off.


Progress:
- Initial `npm test -- tests/audio-tracks.test.ts` exited 1 (module absent), then
  exited 0 with two naming/role/distinction tests after implementation.
- Initial `npx playwright test tests/browser/audio-tracks.spec.ts` exited 1 with
  two missing-Audio-control cases; after wiring both real engine cases passed.
- Expanded `npx playwright test tests/browser/audio-tracks.spec.ts` exited 0:
  three passed. DASH and HLS switch real AAC tracks via the remote, request the
  Hungarian stream, preserve pause/position, play after switching, close via Back,
  and recover through engine retry. Optional native API contract verifies enabled
  flags and safe focus restoration when the second track disappears.
- `npm run check:types && npm run lint && npm run check:format && npm test` exited
  0 with 259 unit tests. Initial type check caught an internal DASH event not
  exported by MediaPlayer.events; binding now uses public STREAM_INITIALIZED,
  STREAM_UPDATED and TRACK_CHANGE_RENDERED plus an actual current-track read
  after selection. Installed HLS types use attrs.CHANNELS/CHARACTERISTICS.

Full npm run check, independent review and visual menu QA completed; evidence below. HLS group
capture and physical TV/provider/audio-output acceptance remain open; no deploy.


Full `npm run check` before the review fix exited 0: type/lint/format/build,
259 unit, 192 browser and 58 Direct tests passed; native checks passed 1004 HTTP
integration and 37 policy/bounds checks. Visual QA inspected the real DASH audio
picker at artifacts/audio-dash.png: two labeled rows, selected check and visible
remote focus. The generation executable reports FFmpeg 9.0; fixture README corrected.

Independent review found default dash.js media-settings persistence could carry
manual language/role/channels/codec choices into other titles through global
localStorage. Add regression that retry creates a fresh English-default engine
and no dashjs_audio_settings is saved. Disable media-settings caching and call
setCurrentTrack with noSettingsSave=true. Initial filtered regression command used
an overly strict grep and found no tests; rerun with the actual case title.
The correctly filtered regression failed: a fresh DASH engine retained Hungarian
instead of its default English. Disabled streaming.lastMediaSettingsCachingInfo
and passed noSettingsSave=true to setCurrentTrack. No other review finding.

Final verification after this fix:
- `npx playwright test tests/browser/audio-tracks.spec.ts tests/browser/cleaner-viewing.spec.ts tests/browser/stream-subtitles.spec.ts tests/browser/subtitle-preferences.spec.ts tests/browser/skip-intro.spec.ts tests/browser/review-fixes.spec.ts`
  exited 0: all 27 passed, including fresh-engine English default and no global
  dashjs_audio_settings record after a manual selection.
- `npm run check:types && npm run lint && npm run check:format && npm test && npm run build`
  exited 0: all static checks, 259 unit tests and production build passed. Build
  retains the existing large-chunk warning.
- `git diff --check` exited 0.

No TV package installed or launched; no live provider-title multi-audio claim,
physical TV decoding, actual speaker output or remote sign-off is implied.
