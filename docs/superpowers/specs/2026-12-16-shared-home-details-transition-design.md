# Shared Backdrop and Logo for Home ↔ Details

Date: 2026-12-16

## Intent

Make the existing Home ↔ Details view transition feel more connected when a
viewer opens the Home spotlight. The spotlight's backdrop image and title logo
should move into their Details positions while the rest of the page keeps the
restrained 180ms crossfade. The header stays live and stationary.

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

Use two transient native view-transition names for the Home spotlight →
Details path and its reverse:

- `shared-backdrop` on the Home hero backdrop image and the Details backdrop
  image.
- `shared-title` on the ready spotlight logo image on both screens.

The Details backdrop currently paints through a CSS `background-image` on
`.detail-background`, with the gradient in `::after`. Split the image into an
`<img>` inside that wrapper so the snapshot contains only the image; leave the
gradient overlay outside the shared snapshot and in the page crossfade. The
Home hero backdrop is already an `<img>`, so the two shared elements are the
same artwork at the same source size.

`pageTransition` decides eligibility before calling `startViewTransition`:

- Home ↔ Details only, when both routes refer to the same media key.
- Both sides have the relevant visible element: backdrop needs an actual
  backdrop image on both screens; title needs a ready logo image on both.
- The old element intersects the viewport, and the destination will be visible
  after its remembered scroll is restored. In practice, reverse sharing is
  skipped when returning to a scrolled Home, and logo sharing is skipped when
  Details was left scrolled away from the heading.
- The transition is already enabled (live catalog, idle playback, app and OS
  motion allowed).

Mark the old elements before starting the transition capture, and mark the new
elements immediately after `flushSync(update)` and scroll restoration, before
the update callback returns. Remove all transient names when the transition is
skipped, finished, superseded, or fails. A rejected capture falls back to the
existing route-update path. Snapshot ownership remains with the browser; no
duplicate React tree or cloned DOM is introduced.

The shared backdrop uses the browser's default geometry interpolation so it
travels from the 75vh hero crop to the 67.5vh Details crop. The logo has the
same 25rem × 7.5rem box in both places, so it translates without scaling. Give
the shared groups a 240ms ease-out motion while the page crossfade stays 180ms;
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

- Add stable media markers to the Home hero backdrop/logo and Details
  backdrop/logo so `pageTransition` can match the route's media key without
  changing React ownership of the elements.
- Keep the existing `catalog-page` root name and reduced-motion/fallback gates.
- Update `tests/browser/page-transition.spec.ts` for the new shared groups:
  spotlight open shows backdrop + logo motion, ordinary poster card keeps the
  plain page crossfade, scrolled/off-screen and missing-logo cases stay plain,
  reverse return preserves focus/scroll, and interruption/reduced-motion paths
  still clean up transient names.
- Record automated evidence in `docs/completed-work.md` and any remaining TV
  check in `docs/backlog.md`; do not claim S90F physical acceptance.

## Done when

Home spotlight → Details visibly morphs the backdrop and title logo on the
S90F-capable browser path, Details → Home reverses it when both endpoints are
visible, and every non-qualifying Home/Details navigation still completes with
the existing crossfade or immediate fallback. Focus, scroll, Back interruption,
and cleanup remain covered by browser tests.
