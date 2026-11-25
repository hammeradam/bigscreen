# Native player design review — 2026-11-13

Review approved and implemented on 2026-11-13. Implementation
and verification are tracked in the [refinement plan](../superpowers/plans/2026-11-13-native-player-refinement.md).
Physical acceptance remains under backlog item 12.

Used UI/UX Pro Max and brainstorming, inspected the native-player React controls,
CSS, playback/hold hooks and native key dispatch, and visually inspected the
1920×1080 browser fixture at `artifacts/tv-design-pass3/native-controls.png`.
This is a browser fixture, not physical TV or live-provider validation.

## Findings and recommended direction

**Remove the player mute control.** The user explicitly does not need it.
Remove its focus stop and player-only wiring. Device volume/mute remains owned
by the remote; this recommendation concerns player chrome only.

**Use an icon-only captions control.** The user explicitly requested removing
its visible text and button styling. The bottom action CSS currently imposes
an 8rem minimum width, making the subtitle control disproportionately heavy.
Use the existing Lucide Captions icon on a transparent, borderless resting
surface with the existing icon-button target size, and retain a clear focus
ring. Keep an accessible name such as “Subtitles, off” or “Subtitles, English”.
Show active state with an additional small mark as well as accent color;
retain the language/off picker, disabled semantics and focus restoration.
A menu opener should expose its dialog/expanded state; a direct toggle can
retain pressed state. Update the old visible-text assertion accordingly.

**Unify fast-forward/rewind input paths.** `useHoldSeek` previews a cumulative
position and commits once on key release for timeline arrows and OK held on
transport buttons. `useVideoPlayback.mediaKeys` instead immediately seeks 10
seconds and ignores browser repeat events. Native `DispatchKey` creates each
keydown without a repeat flag, so native repeated media-key delivery can cause
repeated immediate seeks. Browser and native hold behavior can therefore differ.
Use one hold controller for dedicated media keys and focused transport controls;
keep synthetic phone taps as single skips. Avoid duplicate event handlers.

The current acceleration was explicitly approved on 2026-11-08: 10-second
steps, 20 after one second, 40 after three, at a 400ms cadence. Keep those values
for this refinement unless the user chooses otherwise. Existing tests show a
3.2-second hold previews +2:50. That is rapid enough to need a prominent target
time and cumulative delta, with “Release to seek” visible during the hold.
Keep focus stable, keep controls visible throughout, and commit only once.
Do not imply thumbnail/frame preview: the current preview is a timestamp only.

Two viable seek designs are retaining release-to-commit (recommended: builds
on the already approved interaction) or adding a separate scrub mode with OK to
confirm and Back to cancel (more deliberate, but more remote presses and a new
interaction). Repeated immediate seeks are a poor fit for stream playback because
they can repeatedly interrupt buffering. If hold-preview should freeze playback,
that is a further behavior choice: today playback continues beneath the preview.
Do not silently change play/pause behavior in a visual cleanup.

## Verification evidence

- `python3 /Users/hammeradam/.agents/skills/ui-ux-pro-max/scripts/search.py 'icon button focus accessible name' --domain ux -n 3`
  exited 0; returned compact-control semantics and visible-focus guidance.
- `npm test -- tests/seek-acceleration.test.ts tests/player-chrome.test.ts`
  exited 0; one matching test file and one test passed. There is no matching
  `player-chrome.test.ts`; this command does not establish coverage for that name.
- `npx playwright test tests/browser/cleaner-viewing.spec.ts tests/browser/stream-subtitles.spec.ts`
  exited 0; six tests passed, including held preview/release, focus, idle chrome
  and subtitle selection. The runner's build completed with a chunk-size warning.

These checks establish the current behavior, not acceptance of the proposed
changes. Physical TV input, focus and subtitle acceptance require user sign-off.
