# Fluid Viewport Layout — Design Doc

Status: Draft for approval
Scope: `src/styles.css` + `src/components/ExternalPlayer.css` (+ minor `main.tsx` cleanup)
Target devices: 1080p (1920×1080) and 4K (3840×2160) TVs only. No mobile, no tablet.

## Problem

The live global stylesheet (`src/styles.css`, ~1517 lines) is built on exact pixel
values and fixed-dimension containers. The shell already fills the viewport
(`html`/`body`/`#root`/`.app` all `100vw/100vh`), but everything **inside** the
shell is pinned to fixed pixels, so the layout does not scale fluidly:

- Fixed container heights/widths: `.scroll-page` `calc(100% - 118px)`,
  `.search-page` `calc(100% - 174px)`, `.hero` `605px`, `.detail-background`
  `730px`, `.modal` `900px`/`max-height:990px`, `.player-page`/`.embed-page`
  `1080px`, `.card-art` `340px`, `.wide` `412×230px`, `.catalog-grid` `335px`,
  `.keyboard` `596px`, `.search-field` `70px`.
- Typography and spacing in raw `px` (`body` `24px`, `h1` `66px`, `h2` `32px`,
  topbar `118px`, etc.).
- Absolute/fixed chrome anchored to fixed offsets
  (`.hero-caption` `right/bottom: 76/78px`, `.card-progress`
  `left/right/bottom: 15/15/13px`).
- Zero CSS custom properties; zero `rem`/`vh`/`vw` except the shell's
  `100vw/100vh`.

## Goals

1. Structure the layout in **proportional units** (`vh`/`%`) for container
   geometry, and in **`rem`** (via CSS custom properties) for type and spacing.
2. Drop every exact fixed pixel container dimension listed above.
3. Convert fixed/absolute chrome to a flex/grid flow; **keep** the correct
   `inset:0` cover children that already fill their parent.
4. Scale cleanly to 4K **with no separate breakpoint** — 4K is exactly 2× 1080p
   on the same 16:9 aspect ratio, so proportional units scale it for free.
5. Keep the app functional. The only layout behaviour test is
   `tests/browser/app.spec.ts` (`.home-page` scroll / unscroll); it must keep
   passing. No pixel or position assertions exist, so proportional changes are
   safe on that front.

## Constraints / Non-goals

- **No mobile/tablet responsiveness.** The live CSS has **no**
  `@media (max-width: …)` tiers; its only query is
  `@media (prefers-reduced-motion: reduce)` (~line 1385). Do not invent
  responsive breakpoints to "remove" — there are none to remove.
- **Do not build on `src/styles/refactored/`** (`main.css`/`hero.css`/
  `cards.css`/`player.css`). It is orphaned (nothing imports it), has a buggy
  compounding `px→rem` conversion (e.g. `letter-spacing` lands ~-17px instead of
  -4px), and carries `@media (max-width:1024px)`/`768px` mobile tiers. Borrow
  only its design-token idea; rebuild correctly.
- **Do not reintroduce scale-to-fit.** The commented-out `scale()` path in
  `src/main.tsx` keeps everything fixed — the opposite of this goal.
- `inset:0` cover children (`.hero-background`, `.hero-shade`,
  `.detail-background`/`:after`, `.card-progress`) are **already fluid-correct**:
  they cover a positioned parent. Leave them; only fix the fixed-dimension
  container they sit inside.
- `ExternalPlayer.css` is the **good in-repo reference** for the fluid pattern
  (`rem` + `100vw`/`100vh` + `calc(100vh - 4rem)`); model new code on it, don't
  treat it as a source of fixed px to fix.

## Approach

### 1. Design tokens (CSS custom properties), anchored to `body`

Keep `body { font-size: 24px }` as the **single scaling anchor**, sized for
1080p. Because 4K is 2× and both are 16:9, proportional resolution carries both.
Add a `:root` token block and replace raw px type/spacing with tokens:

```css
:root {
  /* type */
  --fs-hero: 2.75rem;   /* 66px */
  --fs-page: 1.33rem;   /* 32px (h2) */
  --fs-title: 3.13rem;  /* 75px (detail h1) */
  --fs-section: 2rem;   /* 48px (search h1) */
  --fs-body: 1rem;      /* 24px */
  --fs-control: 0.96rem;/* 23px */
  --fs-nav: 1rem;
  --fs-icon: 1.13rem;   /* 27px */
  --fs-small: 0.54rem;  /* 13px */

  /* spacing scale */
  --sp-1: 0.5rem;  /* 12px */
  --sp-2: 0.75rem; /* 18px */
  --sp-3: 1rem;    /* 24px */
  --sp-4: 1.17rem; /* 28px */
  --sp-5: 1.5rem;  /* 36px */
  --sp-6: 2rem;    /* 48px */
  --gutter: 1.5rem; /* topbar 0 72px → 0 3rem */

  /* geometry ratios (viewport-proportional, resolution-independent) */
  --topbar-h: 9.2vh;    /* 118px @ 1080 ≈ 9.2vh */
  --hero-h: 50vh;       /* 605px @ 1080 ≈ 56vh; tune to 50vh for air */
  --detail-h: 60vh;     /* 730px @ 1080 ≈ 68vh */
  --modal-w: 47vw;      /* 900px @ 1920 ≈ 47vw */
}
```

`rem` keys off the 24px anchor, so a `--fs-hero` of `2.75rem` is exactly 66px on
1080p and 132px on 4K — correct scaling with no breakpoint. Viewport-proportional
geometry (`vh`/`vw`) keeps chrome anchored to the live viewport at any
resolution on the 16:9 family.

### 2. Container geometry → proportional units

- **`.scroll-page`**: `height: calc(100% - 118px)` → make the shell a flex
  column and give `.scroll-page` `flex: 1; min-height: 0;` (it already owns the
  scroll). No subtraction of a fixed topbar height.
- **`.search-page`**: `height: calc(100% - 174px)` + `padding-top: 35px` →
  same flex treatment (`flex: 1; min-height: 0`); padding becomes a token
  (`padding-top: var(--sp-5)`).
- **`.hero`**: `height: 605px` → `height: var(--hero-h)` (vh), capping content so
  the shelf grid below it still lays out on the same flow.
- **`.detail-background`**: `height: 730px` → `height: var(--detail-h)`; its
  `inset:0` absolute children already fill it correctly.
- **`.modal`**: `width: 900px; max-height: 990px` →
  `width: var(--modal-w); max-height: 92vh;` padding via tokens.
- **`.player-page` / `.embed-page`**: `1080px` → `100vh` (they already wrap in a
  fixed viewport shell per `ExternalPlayer.css`'s `calc(100vh - 4rem)` pattern).
- Fix the two `calc(100% - Npx)` height pages by flex instead of subtraction so
  the shell column owns the residual height.

### 3. Absolute/fixed chrome → flow (keep `inset:0` cover children)

- **`.topbar`** `height: 118px` → `height: var(--topbar-h)`; it sits at the top
  of the flex column with the scroll/search page as `flex:1` below it.
- **`.hero-caption`** `right/bottom: 76/78px` → flow it into `.hero-content`
  (flex column) or anchor with viewport tokens; avoid fixed offset pixels.
- **`.card-progress`** (`left/right/bottom: 15/15/13px`) and
  **`.card-art`/`.wide`/`.catalog-grid`** fixed px → keep the progress bar as an
  `inset:0`-style cover child of a proportional card; card art sizes via
  `vw`/`vh` or aspect-ratio so it scales.
- **`.keyboard`** `596px` / `flex: 0 0 596px` → `flex: 0 0 var(--kb-width,
  31vw)` or proportional; `.key-grid` already a `grid` — good.
- Leave `.hero-background`, `.hero-shade`, `.detail-background`/`:after`,
  `.card-progress` `inset:0` children as-is — they are the correct fluid cover
  pattern.

### 4. Type & spacing

Replace raw `px` font-sizes, `padding`, `margin`, `gap`, `letter-spacing`,
`border-radius` with the token scale above. `letter-spacing` must use the same
unit as its `font-size` (the refactored WIP's bug was mixing units).

### 5. 4K

No breakpoint. Verify by rendering at 3840×2160: every `vh`/`vw`/`%`/`rem` value
doubles, which is the correct 2× of the 1080p design. The `--hero-h`/`--detail-h`
`vh` values are chosen so content still has air at 4K.

### 6. Player chrome

`ExternalPlayer.css` is already the target shape. Align `Player.tsx`/
`EmbeddedPlayer.tsx` fixed px to the same `rem`/`100vw`/`100vh`
(`calc(100vh - 4rem)`) pattern so the player, embedded, and external variants
share one proportional language.

## Acceptance

- No fixed px container dimensions remain in `src/styles.css` for
  `.scroll-page`, `.search-page`, `.hero`, `.detail-background`, `.modal`,
  `.player-page`, `.embed-page`, `.card-art`, `.wide`, `.catalog-grid`,
  `.keyboard`, `.search-field`, `.topbar`. (Small fixed px on decorative marks,
  borders, and focus rings is acceptable — those are resolution-stable, not
  content-scale.)
- `:root` token block present; type/spacing reference tokens.
- `inset:0` cover children unchanged and still cover their parents.
- `tests/browser/app.spec.ts` (`.home-page` scroll/unscroll) still passes.
- Visual check at 1920×1080 and 3840×2160 shows proportional scaling with no
  clipping and stable focus rings.
- `src/styles/refactored/` remains unimported; no mobile `@media` introduced;
  the `prefers-reduced-motion` query is preserved.

## Files touched

- `src/styles.css` — token block + proportional conversion (primary work).
- `src/components/ExternalPlayer.css` — already fluid; align any stray px.
- `src/App.tsx` / `src/components/{Player,EmbeddedPlayer,ExternalPlayer}.tsx` —
  only if a fixed-px container is declared on the JS side; otherwise no change.
- `src/main.tsx` — remove the commented-out `scale()` path; no other change.
- `refactor-plan.md` — superseded by this doc; update or retire.

## Open questions

1. Should `.hero-h`/`.detail-h` be `50vh`/`60vh` (clean) or tuned to preserve
   the exact 605/730 ratio (`~56vh`/`~68vh`)? Default: clean round values with
   air, confirmed by 1080p+4K eyeball.
2. `.keyboard` width: fixed `31vw` or a `--kb-width` token that can differ by
   variant? Default: single `--kb-width: 31vw`.
