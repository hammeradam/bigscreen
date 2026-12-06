# Phase 2 — Shared controls and overlay pilots

Start from Phase 1's selected palette and overlay drawings. Own shared web
tokens and TV control primitives, the Audio and Resume pilots, and the Exit
confirmation pilot. Coordinate any App or player hunk outside those pilots
with the phase owners.

## 1. Implement the visual roles

- [ ] Audit current values in `src/styles/tokens.css`, `base.css`,
  `controls.css` and `src/phone/phone.css`. Define semantic roles for colors,
  typography, spacing, shape, elevation and motion. Document the shared
  values and their TV/phone size mappings. Preserve the current TV root scale
  and larger-text preference. Leave companion CSS integration to Phase 5.
- [ ] Implement shared button roles in `src/components/UI.tsx` and shared CSS.
  Cover primary, secondary, quiet, destructive, icon, filter and selected
  controls. Show resting, focused, pressed, busy, disabled and combined states.
  Keep stable focus identifiers, accessible names and selection semantics.

## 2. Establish the layering and focus contract

- [ ] Inspect `src/lib/remote.ts`, `src/app/useGlobalKeys.ts`, the shared
  Modal and overlay CSS. Provide a bounded anchored-choice pattern and a
  blocking confirmation pattern that use the existing spatial navigation
  correctly. Document what happens when two layers could claim focus,
  how placement flips or falls back, and when focus may move outside.
- [ ] Test safe initial focus, arrow/OK/Tab, pointer dismissal, Escape and
  held Back. Closing consumes the input once and returns to a visible
  trigger or named fallback if that trigger disappeared. Keep the layer
  within the screen at 1080p and 4K with larger text. Extend
  `tests/browser/focus-scope.spec.ts` where coverage is missing.

## 3. Prove the pattern on existing entry points

- [ ] **Audio.** Convert `src/features/playback/AudioMenu.tsx` and its
  trigger integration to an anchored list with bounded fallback. Focus the
  selected track, expose selection with a check and semantics, and restore
  Audio or Play/Pause on close. Test track removal, long names and preserved
  position and pause state.
- [ ] **Resume.** Update the resume branch in `src/App.tsx` for both native
  and web resume. Anchor to the originating action when available. Give
  unanchored and larger-text entry a short panel. Show title, episode and
  saved time. Back or Cancel restores launch focus and scroll and preserves
  progress. Resume and Start over call their existing paths.
- [ ] **Exit.** Update only the exit branch and its immediate key/focus
  handling in `src/App.tsx`. Focus Keep browsing. Verify held Back cannot
  exit, and root Back in browser preview behaves as designed. Keep the
  existing TV exit command and its failure feedback.

## Checks and handoff

```sh
npm run check:types && npm run lint && npm run check:format
npm run test:browser -- tests/browser/focus-scope.spec.ts tests/browser/audio-tracks.spec.ts tests/browser/viewing-flows.spec.ts tests/browser/couch-remote.spec.ts tests/browser/continue-watching.spec.ts
```

Phase exit requires a reference for token roles, button and overlay usage,
matched before/after screenshots, and tests for pilot focus, selection,
cancellation and fallback. Give downstream owners the API and known runtime
constraints. Record shared files that require coordinated edits.
