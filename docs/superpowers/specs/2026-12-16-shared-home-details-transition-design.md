> Superseded 2026-12-16 by the [CSS motion plan](../plans/2026-12-16-css-page-motion.md),
> following the user decision to use CSS everywhere. Historical design follows.

# Shared Backdrop and Logo for Home ↔ Details

Date: 2026-12-16

> **Revised after browser review (2026-12-16):** Share the entire backdrop
> visual layer (cover image + gradient) as one element, not the bare image.
> Also share the ready title logo. The earlier title-only revision remains in
> history below; the active scope is both composite backdrop and title logo.

## Intent

Make the existing Home ↔ Details view transition feel more connected when a
viewer opens the Home spotlight. The spotlight's backdrop visual and title logo
should move into their Details positions while the rest of the page keeps the
restrained 180ms crossfade. The header stays live and stationary.

This is for the Samsung QE65S90F. Unsupported engines and reduced motion keep
the current immediate/crossfade behavior; no new fallback is added.

## Goals

- Continue the spotlight backdrop composition from Home into the Details
  background as one image-plus-gradient layer.
- Translate the same title logo from the spotlight into the Details heading.
- Preserve focus, exact scroll restoration, same-task Back safety, live
  controls, and the existing transition interruption behavior.
- Share only matching, visible artwork. Otherwise use the existing crossfade.

## Non-goals

- Poster cards expanding into Details or poster-to-backdrop morphs.
- Adding transitions between tabs, search, settings, or other routes.
- Animating Details gradients, body copy, controls, or the header separately.
- Physical TV acceptance or deployment.

## Chosen approach

Use two transient native view-transition names for the Home spotlight →
Details path and its reverse:

- `shared-backdrop` on the composite backdrop wrapper: Home `.hero-visual`
  (containing `.hero-background`/cover image plus `.hero-shade`) and Details
  `.detail-background` (containing `.detail-backdrop` plus `.detail-shade`).
- `shared-title` on the ready spotlight logo image on both screens.

The first implementation named only the bare backdrop image, leaving each
screen's gradient in the page snapshot. The gradients then crossfaded
separately while the image morphed, and the differing crops exaggerated the
jump. The active implementation keeps each gradient inside its shared wrapper
so the whole composition moves and crossfades as one piece, and aligns both
images to the same `object-position: center 42%`. The wrappers keep their
existing physical geometry (75vh hero to 67.5vh Details), so the native group
interpolates the height change.

The brief title-only revision (shared logo, backdrop back in page crossfade)
is superseded by this composite-layer approach.

`pageTransition` decides eligibility before calling `startViewTransition`:

- Home ↔ Details only, when both routes refer to the same media key.
- Both sides have the relevant visible element: backdrop needs a loaded
  cover image and media marker inside the composite wrapper; title needs a
  ready logo image on both.
- The old element intersects the viewport, and the destination will be visible
  after its remembered scroll is restored. In practice, reverse sharing is
  skipped when returning to a scrolled Home, and both roles are skipped when
  Details was left scrolled away from the heading.
- The transition is already enabled (live catalog, idle playback, app and OS
  motion allowed).

Mark the old elements before starting the transition capture, and mark the new
elements immediately after `flushSync(update)` and scroll restoration, before
the update callback returns. Remove all transient names when the transition is
skipped, finished, superseded, or fails. A rejected capture falls back to the
existing route-update path. Snapshot ownership remains with the browser; no
duplicate React tree or cloned DOM is introduced.

The shared backdrop wrapper interpolates from the 75vh hero geometry to the
67.5vh Details geometry with matching object focus. The logo has the same
25rem × 7.5rem box in both places, so it translates without scaling. Give the
shared groups a 240ms ease-out motion while the page crossfade stays 180ms;
reduced motion disables both through the existing bypass and CSS.

## Approaches considered

- **Keep the plain crossfade.** Cheapest, but no spatial continuity between
  the selected spotlight and its Details page.
- **Shared backdrop and logo (chosen).** Both screens already render the same
  backdrop URL and logo asset, so this is a true shared-element move with
  limited extra snapshot cost.
- **Poster card expansion.** Would cover ordinary card opens too, but the card
  poster is different artwork from the Details backdrop, so it would be a
  container morph with a poster-to-backdrop crossfade rather than a shared
  image. Deferred; it can be added later without changing this mechanism.

## Implementation notes

- Keep stable media markers on the Home composite `.hero-visual` and Details
  `.detail-background` wrappers and on `.spotlight-logo` so `pageTransition`
  can match the route's media key without changing React ownership.
- Keep each gradient inside its shared wrapper (`.hero-shade` and
  `.detail-shade`), and align backdrop object focus to `center 42%`.
- Keep the existing `catalog-page` root name and reduced-motion/fallback gates.
- Browser coverage checks that the composite backdrop and ready title logo are
  named and animated, ordinary poster cards and failed/missing artwork keep the
  plain page crossfade or partial sharing, scrolled/off-screen cases stay
  plain, reverse return preserves focus/scroll, and interruption/reduced-motion
  paths still clean up transient names.
- Record automated evidence in `docs/completed-work.md` and any remaining TV
  check in `docs/backlog.md`; do not claim S90F physical acceptance.

## Done when

Home spotlight → Details visibly moves the composite backdrop and ready title
logo on the S90F-capable browser path, Details → Home reverses them when both
endpoints are visible, and every other Home/Details navigation still completes
with the existing crossfade or immediate fallback. Focus, scroll, Back
interruption, and cleanup remain covered by browser tests.
