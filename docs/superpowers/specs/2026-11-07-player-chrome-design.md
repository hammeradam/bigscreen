# Player chrome rework: design

Proposed 2026-11-07; implementation resumed 2026-11-08 after repeated user
instructions to continue. Scope chosen by the user from
three options: rework the player chrome, not a visual-only pass and not a full
player redesign.

## Intent

The native player works, but its chrome reads like a debug overlay. The
timeline is a thin progress bar with no thumb, buffered range or seek feedback;
a permanent instruction sentence competes with real controls; subtitles and
mute are text buttons beside an icon-only top bar; and the subtitle picker turns
35 captured tracks into a wrapped chip wall. This pass makes the same layout
feel like a deliberate TV player without changing provider behavior, playback
semantics or test-pinned control ids.

## Goals

- Make the timeline a first-class remote control: thicker trough, visible
  thumb, buffered range, focus treatment and a time bubble.
- Give seeks immediate feedback (`+10s` / `−10s`) near the timeline.
- Replace the permanent hint sentence with a useful remaining-time readout.
- Establish one control language in the action deck: icon + label, fixed
  widths, selected states.
- Turn the subtitle picker into a predictable single-column list with a check
  on the active track.
- Stop the chrome from hiding while the subtitle dialog is open.
- Keep the existing dark navy + sandy gold visual language and the 3 s idle
  hide.

## Non-goals

- No volume slider, speed control, audio-track picker, PiP or thumbnails on the
  timeline.
- No change to the native cover, VidSrc capture, subtitle fetching, progress
  persistence or provider fallback.
- No new runtime dependencies, no icon family change (Lucide stays).
- No mobile/phone player changes.
- No change to the three-zone layout or the center transport cluster.

## Anti-goals

- Hiding or renaming any `data-focus` id used by tests.
- Removing the visible focus ring, or conveying state with color alone.
- Animating layout properties (width, height, left, top).
- Making the timeline focusable only by pointer.
- Adding provider-facing copy or exposing subtitle text outside the claimed
  track.

## Constraints

- Control ids stay: `player-back`, `player-source`, `player-rewind`,
  `player-toggle`, `player-forward`, `player-timeline`, `player-subtitles`,
  `player-mute`, `subtitle-off`, `subtitle-option-N`.
- `Subtitles off` must remain contiguous text; `stream-subtitles.spec.ts`
  asserts it.
- The idle hide must still fire after 3 s of playback while focus is on a
  control; `cleaner-viewing.spec.ts` pins that behavior.
- Arrow Left/Right on the timeline must keep focus and seek; no Up/Down seek
  shortcut that would break spatial navigation.
- 1080p reference: `1rem = 24px`. All sizes stay token-based or player-local
  custom properties.
- Reduced motion is already enforced globally; new motion must use only
  opacity/transform.

## Design

### 1. Layout

```
┌──────────────────────────────────────────────────────────────┐
│ ←   Title                                      ⚙             │  top scrim
│     S1 E2 · Episode                                          │
│                                                              │
│              ⟲10        ( ▶ )        10⟳                     │  centre transport
│                                                              │
│  0:42   ──────────●────────────  48:10                       │  timeline + bubble
│  [ Captions  Subtitles off ]  [ Mute ]            −47:28     │  action deck
└──────────────────────────────────────────────────────────────┘
```

The grid, scrims and center transport stay where they are. The top bar only
gets a text shadow on the title and metadata so bright frames do not swallow
them.

### 2. Timeline

- Trough: `0.5rem` tall, `--radius-control` ends, background `#081018d9` with
  an inset `#ffffff66` hairline. This reads over both dark and bright frames
  without relying on video content.
- Buffered range: `#ffffff40`, behind the played fill.
- Played range: `--accent`.
- Thumb: `0.625rem` white dot with a `0.125rem` accent ring and a soft shadow.
  It grows to `0.875rem` while the timeline is focused.
- Hit area: the trough sits in a `1.75rem` row so the focus ring and remote
  target are easier to read at distance.
- Focus: the trough gets a `0.125rem` white ring; the thumb grows. No outline
  on the wrapping slider itself.
- Time bubble: a dark chip above the thumb showing `clock(time)`. After a seek
  it prefixes `+10s` or `−10s` and clears after 900 ms. Also visible while the
  timeline is focused. It is clamped `2.5rem` inside either end so it never
  leaves the viewport.
- Markup: the track keeps `data-focus="player-timeline"`, `role="slider"` and
  `aria-valuetext`; buffered/played/thumb layers are presentational.

### 3. Seek feedback

`PlayerControls` owns a `jump(delta)` wrapper around `seek(delta)`: it seeks,
sets the bubble flash, clears any previous timer, and clears the flash after
900 ms. Rewind/forward buttons and Left/Right on the timeline both use it.
Device media keys keep their existing path in `useVideoPlayback` and seek
without a visual flash; that is acceptable because the timeline still updates.

The bubble is `aria-hidden`; the slider's `aria-valuetext` remains the
authoritative announcement.

### 4. Action deck

- Subtitles and Mute stay left-aligned as icon + label buttons. Both get a
  fixed `8rem` minimum width and start-aligned content so the row does not
  shift when labels change (`Mute` ↔ `Unmute`, `Subtitles off` ↔ `Subtitles
  on`).
- Subtitles on uses the existing `.selected` treatment; the icon and text
  state are the primary signal, color is secondary.
- The permanent hint sentence is removed. In its place, right-aligned
  remaining time `−47:28`, tabular, `--text-secondary`, with an `sr-only`
  spoken form (`47 minutes remaining`).
- The center transport is unchanged apart from inheriting the new motion.

### 5. Subtitle dialog

- `.subtitle-options` becomes a single-column grid with `0.25rem` gaps, a
  `55vh` scroll cap and a little end padding for focus rings.
- Every option is a full-width row, `2.75rem` minimum height, left-aligned
  icon/text, with the active row using `.selected` plus an `aria-hidden` check
  at the end.
- Off stays first. Labels, ids, `role="group"`, `aria-pressed` and the dialog
  name `Subtitles` are unchanged.
- Single-column traversal is the point: Up/Down moves one row and
  `scrollIntoView({ block: "nearest" })` reveals it. The 35-track case becomes
  a long list instead of a zig-zag grid.

### 6. Buffering

Change the in-page copy to `Buffering…` so it does not duplicate the native
`Loading video…` cover. Keep the spinner, the top-center placement and
`role="status"`; restyle it as a dark chip with a hairline border so it matches
the new bubble.

### 7. Motion and idle chrome

- Chrome reveal: opacity plus a `0.25rem` vertical settle (top moves down,
  bottom moves up), 180 ms ease-out.
- Chrome hide: opacity only, 120 ms ease-in. `visibility` is delayed by the
  same duration so hidden controls cannot take focus.
- The 3 s timer stays. New rule: it is not armed while the subtitle dialog is
  open. Implemented as a pure `shouldArmHideTimer({ playing, buffering, error,
  ended, menuOpen })` helper so it can be unit-tested without a DOM.
- Existing behavior stays: when chrome hides, focus moves to
  `player-surface`; any key reveals chrome and focuses `player-toggle`.

### 8. Buffered data

`useVideoPlayback` exposes `buffered`, the end of the last `video.buffered`
range, updated on `loadedmetadata`, `progress` and `timeupdate`. The player
converts it to a percentage. No new persistence or provider call.

## Accessibility

- Every interactive control keeps the app focus ring; the timeline ring moves
  from the whole slider box to the trough.
- Timeline state is exposed through `aria-valuemin/max/now/valuetext` as today.
- Subtitle state uses visible text plus check and `.selected`, not color alone.
- Remaining time has a screen-reader form; the visual `−` is hidden.
- Bubble and check icons are decorative (`aria-hidden`).
- The action deck keeps 44×44 CSS-px minimum targets; the timeline hit area is
  taller than before.
- Focus is never hidden under the chrome: dialogs are scrimmed above it, and
  closing a dialog restores focus to a still-visible control while the hide
  timer was paused.

## Testing

Automated, in the existing suites:

- Unit (`tests/player-chrome.test.ts`): `shouldArmHideTimer` is true only while
  playing without buffering, error, ended or an open menu.
- Browser (`cleaner-viewing.spec.ts`):
  - Forward shows the time bubble with `+10s`, then it clears.
  - Focusing the timeline shows the bubble; blurring hides it.
  - The timeline trough is at least `0.4rem` tall and the buffered layer
    exists.
  - Remaining time renders in the action deck.
  - Existing idle-hide, media-key, timeline-focus and contrast tests still pass.
- Browser (`stream-subtitles.spec.ts`): option rows stack in one column (same
  x, increasing y), and the chosen row carries `.selected` and a check icon.
- Full `npm run check`.

Manual, physical TV (needs explicit user sign-off):

- Timeline legibility at viewing distance over dark, bright and letterboxed
  frames.
- Bubble and thumb visibility; remote focus ring.
- Subtitle list traversal with a real 35-track VidSrc title.
- Chrome hide/reveal and remaining time.

## Rollout

No build or protocol change. The work lands as one local commit after approval
and green checks; the existing uncommitted subtitle/cover fixes stay separate.
Physical TV validation is recorded against the installed build id and is not
marked passed without user sign-off.
