# Shared Backdrop and Logo for Home ↔ Details

Date: 2026-12-16

> **Revised after browser review (2026-12-16):** Only the ready title logo is
> shared between Home and Details. The shared backdrop was removed: its
> different crop and independent Details gradient read as a jump. The backdrop,
> gradient, and page now use the existing crossfade. The original two-element
> design text below is retained as history; the active scope is the title logo.

## Intent

Make the existing Home ↔ Details view transition feel more connected when a
viewer opens the Home spotlight. The spotlight's title logo should move into
its Details position while the rest of the page, including the backdrop and
gradient, keeps the restrained 180ms crossfade. The header stays live and
stationary.

This is for the Samsung QE65S90F. Unsupported engines and reduced motion keep
the current immediate/crossfade behavior; no new fallback is added.

## Goals

- Continue the spotlight backdrop from Home into the Details background.
- Translate the same title logo from the spotlight into the Details heading.
- Preserve focus, exact scroll restoration, same-task Back safety, live
  controls, and the existing transition interruption behavior.
- Share only matching, visible artwork. Otherwise use the existing crossfade.

## Non-goals

- Poster cards expanding into Details or poster-to-backdrop morphs.
- Adding transitions between tabs, search, settings, or other routes.
- Animating Details gradients, body copy, controls, or the header.
- Physical TV acceptance or deployment.

## Chosen approach

Use one transient native view-transition name, `shared-title`, for the ready
spotlight logo image on the Home spotlight → Details path and its reverse. The
backdrop and Details gradient remain inside the page snapshot and crossfade;
attempting to morph the backdrop separately exposed the two crops and an
independent gradient fade, so it was removed after browser review.

The original implementation split the Details backdrop image out of its CSS
background into an `<img>` so it could share `shared-backdrop`, while keeping
the gradient overlay outside the shared snapshot. That split and the backdrop
markers were reverted with the backdrop role.

`pageTransition` decides eligibility before calling `startViewTransition`:

- Home ↔ Details only, when both routes refer to the same media key.
- Both sides have a ready visible title logo image.
- The old logo intersects the viewport, and the destination logo will be
  visible after its remembered scroll is restored. In practice, reverse sharing
  is skipped when returning to a scrolled Home, and logo sharing is skipped when
  Details was left scrolled away from the heading.
- The transition is already enabled (live catalog, idle playback, app and OS
  motion allowed).

Mark the old title logo before starting the transition capture, and mark the
new logo immediately after `flushSync(update)` and scroll restoration, before
the update callback returns. Remove the transient name when the transition is
skipped, finished, superseded, or fails. A rejected capture falls back to the
existing route-update path. Snapshot ownership remains with the browser; no
duplicate React tree or cloned DOM is introduced.

The logo has the same 25rem × 7.5rem box in both places, so it translates
without scaling. Give the shared title group a 240ms ease-out motion while the
page crossfade stays 180ms; reduced motion disables both through the existing
bypass and CSS.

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

- Keep the stable media marker on the Home/Details spotlight logo so
  `pageTransition` can match the route's media key without changing React
  ownership of the elements.
- Keep the existing `catalog-page` root name and reduced-motion/fallback gates.
- Browser coverage checks that only the ready title logo is named and animated,
  ordinary poster cards and failed/missing logos keep the plain page crossfade,
  scrolled/off-screen cases stay plain, reverse return preserves focus/scroll,
  and interruption/reduced-motion paths still clean up transient names.
- Record automated evidence in `docs/completed-work.md` and any remaining TV
  check in `docs/backlog.md`; do not claim S90F physical acceptance.

## Done when

Home spotlight → Details visibly moves the ready title logo on the S90F-capable
browser path, Details → Home reverses it when both logos are visible, and every
other Home/Details navigation still completes with the existing crossfade or
immediate fallback. Backdrop, gradient, focus, scroll, Back interruption, and
cleanup remain covered by browser tests.
