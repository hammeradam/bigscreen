# Phase 4 — Player, track selection and provider handoff

Start from Phase 2's integrated primitives and Audio pilot. Own player,
first-play provider setup, source and player recovery. Coordinate changes to
the playback branches in `src/App.tsx` with the Phase 3 owner. Native cover
work can be isolated from web player changes. Keep playback/provider behavior,
stored progress and native/phone protocol contracts unless a design decision
explicitly changes them.

## 1. Chrome and player states

- [ ] Trace `Player`, `PlayerControls`, `PlayerModals` and the player CSS
  through local/native video, captured streams, preview and external playback.
  Make a capability matrix for available seek, Audio, Subtitles, next episode,
  buffering, retry and provider fallback actions. Use it to avoid dead focus
  targets when controls appear or disappear.
- [ ] Apply token roles to the title scrim, transport, timeline, footer and
  feedback. Demonstrate bright and dark frames with normal and larger text.
  Preserve first-input wake, idle hide, hold-to-seek preview and release,
  volume feedback with chrome hidden, footer focus order, Skip intro dismiss
  and credits Next episode.
- [ ] Rework interruption and completion in `PlayerModals.tsx`. Show title
  and episode context, one dominant recovery action and one focus owner if
  a picker was already open. Keep local notices in context while playback
  continues. On the completion surface show Up next and the countdown when
  applicable. Verify cancellation, replay, no-next and Back behavior.

## 2. Tracks, form and first-play setup

- [ ] Extend the Phase 2 picker for short subtitle lists in
  `SubtitleMenu.tsx`. Use a bounded panel for long lists and a dedicated
  view for OpenSubtitles language, account setup and results. Cover Off,
  selected and downloaded tracks, no embedded tracks, failed searches,
  cancelled downloads, restored focus and retained search context. Retain
  in-flight cancellation and per-title preference behavior.
- [ ] Turn `SourceDialog.tsx` into a contextual form with inline validation,
  retained draft where navigating within the form, and explicit Play,
  Resume or Start over. Preserve phone text entry, HTTPS/WebVTT guidance,
  storage failure and retry behavior. Consolidate duplicate error messages
  for the same failed edit.
- [ ] Move `PlaybackSetup.tsx` to a guided first-play view. Preserve each
  provider capability explanation, selection through Back, save, and
  cancellation. Connect to the existing settings choices without changing
  provider defaults or saving an unconfirmed choice.

## 3. App-owned provider entry and return

- [ ] Align `DirectCursorPlayer.tsx`, browser/embedded/external wrappers
  and the native `Program.cs`, `LoadingArtwork.cs` and
  `MorphingVideoLoader.cs` with the loading and error language. Verify
  loading, success, timeout/fallback, cursor handoff and Back with
  fixtures. Keep existing provider input behavior and native cover timing.
- [ ] Confirm return to the launching control and scroll within the running
  app. Record any WebView reload restoration gap under the existing
  backlog follow-up with the reproducing path and fixture. Keep provider
  capability and physical acceptance results distinct from fixture results.

## Checks and handoff

```sh
npm run check:types && npm run lint && npm run check:format
npm run test:browser -- tests/browser/audio-tracks.spec.ts tests/browser/cleaner-viewing.spec.ts tests/browser/opensubtitles.spec.ts tests/browser/subtitle-preferences.spec.ts tests/browser/stream-subtitles.spec.ts tests/browser/skip-intro.spec.ts tests/browser/playback-regressions.spec.ts tests/browser/player-return.spec.ts tests/browser/direct-cursor.spec.ts tests/browser/stream-handoff.spec.ts tests/browser/viewing-flows.spec.ts
npm run test:native
```

Run the unit files relevant to behavioral changes and the native check when
the host changes. Phase exit requires the capability matrix, bright/dark
and large-text captures, reproducible overlay and recovery flows, and a
handoff listing host or provider checks still awaiting physical acceptance.
