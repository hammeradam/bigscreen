# Home spotlight artwork — 2026-11-07

User requested more visible background artwork and a brighter featured title area.

## Changes

- Increased the Home hero minimum height from 52vh to 62vh, revealing more of
  the backdrop vertically while retaining cover sizing and proportional TV scaling.
- Narrowed the text column from 51% to 46%, giving artwork more open space.
- Removed the backdrop opacity reduction; artwork now renders at full opacity.
- Localized the horizontal readability gradient behind the content, reaching
  transparency at 78%, and shortened the bottom fade from 36% to 24%.
- Set backdrop positioning to center 42% to balance the taller composition.

The ui-ux-pro-max UX search returned applicable text-contrast guidance. Its
React image-layout searches found no verified match; CSS layout decisions use
existing project conventions and general layout guidance.

## Verification

- `npm run build` — exit 0 (existing large-chunk advisory).
- `npx prettier --check src/styles/features-shell.css` — exit 0.
- `git diff --check` — exit 0.
- Initial three-file browser run: 31 passed; 2 infrastructure failures
  (dev server connection refused and missing trace artifact during teardown).
- `npx playwright test tests/browser/scroll-navigation.spec.ts tests/browser/app.spec.ts tests/browser/ui-refinement.spec.ts --output=/tmp/bigscreen-spotlight-playwright --workers=1`
  — exit 0, 33 passed (1.2m), including Home return/focus and TV layout at
  1080p and 4K. Both earlier infrastructure failures passed in this rerun.
- Inspected the production Home screenshot: artwork is clear on the right;
  title, synopsis, metadata and actions remain readable.

Physical TV appearance is not signed off. Existing TV design acceptance stays
open in backlog item 7; no physical or provider checks are marked passed.

## Requested height adjustment — 2026-11-07

Set the hero minimum height to 75vh as requested.

- `npm run build` — exit 0 (large-chunk advisory only).
- `npx prettier --check src/styles/features-shell.css` — exit 0.
- `git diff --check` — exit 0.
- `npx playwright test tests/browser/app.spec.ts --grep 'returning from TV shows|TV layout fills' --output=/tmp/bigscreen-hero75-playwright --workers=1`
  — exit 0: 4 passed, covering 1080p/4K Home navigation and layout.

Physical TV acceptance remains pending.
