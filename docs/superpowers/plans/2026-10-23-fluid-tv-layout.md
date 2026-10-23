# Fluid TV Layout Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Scale the existing TV UI proportionally at 1080p and 4K while preserving navigation and playback.
**Architecture:** A viewport-scaled root rem anchor, semantic tokens, flex page shell, proportional artwork, and grid player chrome. Keep intentional decoration/notification overlays.
**Tech Stack:** React, CSS, Vite, Playwright.
**Spec:** docs/superpowers/designs/2026-10-23-fluid-tv-layout-design.md

## Global Constraints
- Only 1920×1080 and 3840×2160; no mobile breakpoints or dependencies.
- Preserve existing working-tree changes, focus attributes and DOM ordering.
- Work in the existing checkout to retain the uncommitted app foundation; do not commit unrelated staged work.

## Review Focus
- Home focus restoration at 4K must reset the actual scroll container.
- Long dialog content must scroll within the viewport.
- Artwork must retain proportions across catalog and shelf variants.
- SVG icons with React numeric dimensions must scale with typography.
- Player controls must fill the viewport and remain reachable.

### Task 1: Regression coverage
**Files:** tests/browser/app.spec.ts
**Interfaces:** Existing remote-navigation selectors; produces regression evidence for the fluid layout.
- [x] Run baseline build, unit and browser tests.
- [x] Extend Home regression to 4K and assert proportional typography plus viewport scroll bounds; observe failure before implementation.

### Task 2: Fluid CSS
**Files:** src/styles.css, src/components/ExternalPlayer.css
**Interfaces:** Existing DOM class names; consumes the unchanged React structure.
- [x] Add viewport root anchor and shared rem tokens; convert pixel dimensions once from 24px baseline.
- [x] Replace fixed shell geometry and page height subtractions with flex sizing. Convert hero/caption, artwork, dialog and player geometry to proportional flow/grid layout.
- [x] Scale numeric SVG dimensions through CSS using their declared dimensions.
- [x] Run browser regression and inspect target-resolution screenshots and geometry.

### Task 3: Verification and review
**Files:** plan and design documentation; CSS/tests from earlier tasks.
- [x] Run build, unit tests and full browser suite.
- [x] Audit remaining pixel dimensions and positioned elements; retain only intentional overlays.
- [x] Have a fresh reviewer inspect changed files against the approved design; address substantive findings.
- [x] Record results and leave changes reviewable in the working tree.

## Execution rulings
- User's “do it” authorizes implementation without another plan approval round.
- Current work includes uncommitted dependencies; continue in place instead of a worktree that would omit them.


## Verification record
- Build: passes (TypeScript, Vite, Tizen finalization).
- Browser suite: 12 passed, 2 failed. All 12 app.spec.ts cases pass, including Home focus/scroll restoration at 1920×1080 and 3840×2160, loaded artwork dimensions, scaled icons, viewport bounds, dialog bounds, and the existing production 80px heading assertion.
- The two provider browser failures were present before editing: they expect VidSrc iframe URLs while the current app uses the Cinezo/native provider paths.
- Unit suite: 7 passed, 2 failed; the same pre-existing providers.test.ts expectations failed before editing. Provider code was left untouched.
- Visual/geometry inspection: Home, catalog, details, source dialog, search, native video controls, and external player at both viewport sizes. Long dialog content scrolls inside a 990px/1980px outer box, with bottom bounds 1035px/2070px.
- Reviewer caught loaded images contributing intrinsic height to the ratio grid; a failing loaded-image regression reproduced it. Fixed with an inset cover layer; both resolution cases now pass. Review recheck found no remaining substantive issue.
- CSS audit: live global CSS has zero px dimensions (previously 478) and 13 absolute/fixed declarations (previously 21). External player CSS has zero px dimensions and zero absolute/fixed declarations (previously 1 and 2 respectively).
- Remaining positioned elements are intentional brand decoration, background/shade cover layers, artwork/badge/progress/episode overlays, modal scrim, toast, and error banner.
- Numeric Lucide size attributes remain in React; CSS maps them to rem so they scale. No application logic or markup changes were needed.
- Artwork uses a percentage ratio box with an inset image layer for older TV engines; no dependency on aspect-ratio support. Root divisor and hero type multiplier stay variable expressions to prevent production CSS minification from rounding the exact 1080p heading size.
- Physical Samsung device rendering/playback was not tested. Legacy EmbeddedPlayer geometry was refactored, but its app route is covered by the pre-existing failing provider tests rather than a successful live-provider run.
- User subsequently requested committing the layout changes; unrelated staged files are excluded.


## Artwork follow-up
- User approved removing arbitrary artwork height overrides and preserving complete images.
- Removed --art-height. Poster art uses 2:3 everywhere; wide and episode art uses 16:9. object-fit:contain prevents cropping when a source has an unusual ratio.
- Updated loaded-poster regression from the old 260×280 crop to the complete 260×390 poster at 1080p, doubled at 4K. Watched both resolution tests fail on the previous crop before applying the change. Added episode 16:9 and missing-art fallback checks at both resolutions.
- Review identified the older Chrome target ignoring inset; the artwork cover now uses explicit top/right/bottom/left anchors.


## Readable-value follow-up
- User requested replacing mechanically converted repeating decimals everywhere in the live CSS.
- Shared spacing and typography now use consistent tokens; standalone dimensions use simple fractional rem values, viewport proportions use compact percentages, and fine strokes/letter spacing use short decimals. No live dimensional value has more than three decimal places.
- Retained exact 2:3 and 16:9 artwork ratios and the viewport scaling anchor. The hero type token retains exact arithmetic to satisfy the existing 80px production assertion.
- Poster tests now verify useful card width bounds and the exact 2:3 shape instead of preserving the old 260px width after rounding layout proportions.
- All 12 app browser cases passed. Review caught a divider rounded to zero and invalid negative variable syntax; corrected both before final verification.
- Orphaned src/styles/refactored styles remain unused and untouched, as required by the original scope.
- Final verification after the review fixes: build passes; all five targeted Home, production-heading, and 1080p/4K geometry cases pass. CSS declaration validation reports no invalid declarations, and the live CSS audit finds zero dimensions with more than three decimal places.
