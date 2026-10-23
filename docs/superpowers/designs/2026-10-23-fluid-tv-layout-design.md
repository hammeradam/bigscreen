# CineSphere fluid TV layout

## Intent and scope
Modernise the live TV interface so its layout and controls scale proportionally between 1920×1080 and 3840×2160. Preserve the existing appearance at 1080p, remote navigation, focus visibility, Home scrolling, playback, dialogs, and routing. This is a CSS layout refactor, not a visual redesign. Mobile/tablet layouts, scale transforms, new dependencies, and importing the orphaned `src/styles/refactored/` styles are out of scope.

## Approaches and decision
The user has selected fluid viewport layout. Structure uses percentages, viewport units, flex and grid; typography and spacing use rem and shared custom properties. This removes rigid page geometry while keeping the current proportions.

A scale-to-fit wrapper was rejected because it retains fixed internal geometry. Merely converting pixels to rem would scale dimensions but leave absolute chrome and brittle fixed page heights in place. The orphaned refactored styles are not a viable foundation: their conversions compound incorrectly and include unsupported mobile tiers.

## Scaling and tokens
Use one viewport-dependent root font-size equivalent to 24px at 1080p (`html { font-size: 2.222222vh; }`). Set body font-size to `1rem`. This corrects a technical detail in the handoff: rem resolves against html, not body. At 2160px viewport height, one rem becomes 48px. Both targets are 16:9, so no 4K breakpoint is needed. The viewport means CSS viewport size; a TV exposing a 1920×1080 logical viewport will use the 1080p layout even on a physical 4K panel.

Define shared spacing, typography, page gutter, control size, radius, and focus tokens in the live stylesheet. Convert each existing pixel measure once using its value divided by 24; do not compound conversions through parent font sizes. Prefer semantic tokens for repeated values and direct rem values for one-off details. Zero stays unitless. Small rendering-specific pixel values may remain where justified; avoid arbitrary minimum pixel sizes that would defeat proportional scaling.

## Layout structure
Make the application shell a viewport-sized flex column with min-height: 0. Keep the topbar in normal flow, sized by scalable padding/control dimensions. Its content area consumes remaining space with flex: 1 and min-height: 0. Remove the root fixed top/left positioning and the scroll-page subtraction of a 118px topbar. Preserve the actual Home scroll container and its overflow so existing focus restoration can scroll it to zero.

Size the hero and detail composition relative to viewport height (approximately the existing 605/1080 and 730/1080 proportions). Use percentage/grid tracks and bounded content widths for hero copy instead of 860px and related fixed limits. Place caption/chrome in grid or flex flow where practical. Decorative background/shade layers may retain position:absolute with inset:0 inside positioned parents; they intentionally cover the parent.

Use grid/flex tracks for shelves and catalog cards. Preserve the existing visible card density and poster/wide artwork proportions using fluid track sizing and aspect-ratio or a compatible proportional fallback. Replace 340px/335px poster and 412×230px wide dimensions. Retain horizontal shelf navigation and scrolling. Keep progress and badge overlays attached to their artwork where this is clearer than normal flow.

Dialogs use a viewport-relative width (approximately 900/1920 of the viewport), viewport-bounded height, scalable padding, and internal overflow. The scrim remains an overlay covering the application. Toasts and other actual overlays may retain positioned anchoring when required; converting positioning is driven by layout purpose, not a blanket ban.

Player and embed screens fill the available viewport rather than declaring 1080px heights. Use grid overlay layers for video and controls where appropriate. In ExternalPlayer.css, make header and content normal flex rows, with content flex:1 and min-height:0; remove fixed header placement, the guessed 4rem offset, and the matching height subtraction. Preserve stacking, fullscreen behavior, iframe/video sizing, and remote focus order. Inspect inline dimensions in player components as part of the refactor.

## Constraints and implementation discretion
Only src/styles.css and src/components/ExternalPlayer.css are live styling foundations. Make minimal component markup changes if a layout needs a wrapper; preserve identifiers, focus attributes, handlers, and DOM navigation order. Do not overwrite unrelated working-tree changes or stage them. Existing reduced-motion behavior remains. Use CSS supported by the documented Tizen target, preferring existing flex/grid patterns and avoiding newer units such as dvh or container queries. Exact token names, track formulas, and which genuine overlays retain positioning are implementation decisions, assessed against the existing screen proportions.

## Validation and acceptance
Run the build, unit suite, and browser suite. The current tests/browser/app.spec.ts contains multiple tests, contrary to the handoff, including a hero font-size assertion of 80px. Playwright is configured for 1920×1080 and the live stylesheet ends with an 80px hero heading override: preserve that computed size through its rem equivalent (10/3 rem). If an assertion encodes a different viewport assumption, report and address that explicitly rather than silently deleting it.

Verify Home scrolls down to TV shows and returns to scrollTop zero for both featured actions. Inspect Home, catalog, details, a modal, native playback, and external/embedded player layouts at both target viewport sizes. Confirm readable controls, no clipped chrome, sensible scroll bounds, and proportionally doubled computed type/spacing at 4K. Browser emulation validates CSS geometry, not physical Samsung playback or device rendering; report any device verification still needed.

Audit remaining pixel dimensions and absolute/fixed positioning in the live styles and touched components, explaining intentional exceptions. Do not add mobile breakpoints. Completion requires the targeted Home regression to pass and any other existing failures to be identified with evidence.


## Approved artwork correction
The user requested full images and consistent ratios rather than preserving the old per-screen crops. Use 2:3 poster boxes throughout shelves, catalog, and search; use 16:9 boxes for wide cards and episode stills. Use object-fit:contain so unusual source ratios and poster fallbacks in wide cards remain fully visible. Remove --art-height and all per-screen artwork sizing overrides. A percentage-padding ratio box provides compatibility with older TV engines.
