# Phase 1 — Baseline and visual direction

Use the [overhaul plan](../2026-12-06-visual-overhaul.md) as the product brief.
Work from the assigned base commit. Own fixture capture, visual proposals and
the design decision record. Keep the application build unchanged for the
baseline. Use the existing tests, catalog fixture data and local video clips.

## 1. Capture the starting point

- [ ] Run the couch, catalog and player baselines below. Save the tested commit,
  viewport, text-size preference, initial route, fixture state and exact inputs
  with each screenshot. Record an unavailable baseline explicitly.
- [ ] Capture TV Home with and without artwork, series Details with several
  seasons, Search with keyboard and results, Continue Watching resume, player
  with Audio and Subtitles open, playback interruption, and TV phone approval.
  Capture at 1920 × 1080 and 3840 × 2160 with normal and larger app text.
  Use both a bright and dark frame for the player.
- [ ] Capture phone pairing, connected Remote, Browse Details and reconnect at
  320px and 390px. Include a short landscape viewport and 200% text. Use
  fixture QR codes and synthetic device names in shared captures.
- [ ] Record arrows, OK and Back steps for Home → Play/Resume, Search → result
  → Details → Back, Details → first episode, Player → track choice → Player,
  and playback failure → source screen. Report the initial focus and return
  target alongside the counts. Compare with the
  [couch pass](../../../reviews/2026-12-05-couch-remote.md), including the
  one-OK first-episode shortcut in the one-season fixture.

## 2. Make the visual choices reviewable

- [ ] Put the navy/amber direction from the conversation mockup beside one
  palette variant using matching crops, copy and layout. Show Home, series
  Details, player with a track picker and paired phone Remote. Include the
  pairing approval and one failure example so the error color has context.
- [ ] Annotate roles and exact hex values for canvas, panel, raised surface,
  text, primary action, focus, selection, progress, success and danger.
  Provide type, spacing, icon and motion starting values. Include computed
  contrast for text and control pairs over their composed backgrounds.
- [ ] Draw the nine dialog transitions from the [overlay decisions](../2026-12-06-visual-overhaul.md#overlay-decisions).
  Specify trigger, initial focus, close paths, focus return, available space
  and panel fallback. Show the focused-and-selected state and long labels.
- [ ] Give the coordinator the candidate comparison and baseline evidence.
  Record the palette and overlay decisions selected by the user or
  coordinator under their stated direction. Flag unresolved choices that
  affect a downstream component before it starts.

## Checks and handoff

```sh
npm run test:browser -- tests/browser/couch-remote.spec.ts tests/browser/catalog-polish.spec.ts tests/browser/audio-tracks.spec.ts tests/browser/opensubtitles.spec.ts
npm run test:direct -- tests/direct/phone.spec.ts
```

Phase exit requires a repeatable capture manifest, before-state images,
remote-step counts, a selected palette/role sheet and overlay drawings.
Put large captures under `artifacts/visual-overhaul/baseline/` and provide an
accessible copy or paths the next agent can read. Commit the compact decision
record and fixture instructions when applicable. Update the coordinator with
the evidence location, selected roles and remaining decisions.
