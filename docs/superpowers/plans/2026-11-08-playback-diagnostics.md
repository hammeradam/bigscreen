# Playback source diagnostics

User approved implementing reporting after two TV log inspections could not
attribute completed handoffs. Work in the current checkout, preserving changes.

Design: a separate 32-entry playback-transition history and latest metrics in
`/tv/diagnostics.current.playback`, persisted by the existing bounded journal.
Native host derives provider/transport from its trusted launch and validated
capture, then binds app observations to the claimed launch. App reports only
state, time, dimensions, decoded-frame count and a controlled error category.
Never log source URLs, credentials, tokens, title text or launch IDs. Keep prior
playback transitions when navigation events roll over. Distinguish video-decoded,
video-present-without-frame-counter and playing-no-video evidence. The original
scope built a development package only. A later user request authorized an
install-only deployment; the signed update was installed (build
`298c3eb216b978b9`) and then launched for endpoint verification. The running
build serves `current.playback` and has reported `vidlink`/`dash` at
`CaptureRequested`.

Work status:
- Native source binding, telemetry validation and durable bounded history: complete. `npm run test:native` exited 0: 972 HTTP integration and 37 policy checks. Privacy, claimed-launch gating, stale/malformed rejection, ring bounds, persistence and final-metric retention are covered.
- App metrics observer and regression coverage: complete. Focused Vitest passed 2 tests; handoff browser spec passed 5 tests, including real unsupported-codec reporting. Observer reports decoded and presented counters separately without page/error/source text.
- Full checks, native build and documentation: complete. Final `npm run check` exited 0: types/lint/format/builds, 237 unit, 169 browser and 58 Direct tests, 972 native HTTP integration and 37 policy checks passed. `npm run build:direct` exited 0 and produced the development TPK with zero Tizen compile warnings/errors. `git diff --check` exited 0. Independent review's final-metric retention finding was fixed with RED→GREEN coverage. The package was later signed and installed on QE65S90FATXXH with `tizen install` (exit 0, build `298c3eb216b978b9`) and not launched; physical source/frame verification remains under backlog item 14.

Verify RED→GREEN native/JS/browser tests, `npm run check`, `npm run build:direct`
and `git diff --check`. Physical/provider acceptance needs user sign-off.
Backlog item 15 remains the ordered open-work entry until implementation finishes;
record deployment/physical verification under item 14 afterward.
