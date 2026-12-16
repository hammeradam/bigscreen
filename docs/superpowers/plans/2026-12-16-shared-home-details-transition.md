> Superseded 2026-12-16 by the [CSS motion plan](2026-12-16-css-page-motion.md),
> following the user decision to use CSS everywhere. Historical record follows.

# Shared Home ↔ Details Backdrop and Logo Implementation Plan

> **Performance follow-up 2026-12-16:** The implementation below remains complete,
> but TV motion acceptance is open after the user's slow-motion report. Actual
> route captures and discarded experiments are recorded in the
> [performance investigation](../../reviews/2026-12-16-tv-transition-performance.md).
> Next TV motion strategy is awaiting a user decision; open work remains in
> [backlog #37](../../backlog.md#37-cinesphere-visual-overhaul).

> **Scope revision 2026-12-16 after browser review:** The bare shared backdrop
> was first removed, then reintroduced as the complete composite visual layer:
> Home `.hero-visual` (image + `.hero-shade`) and Details `.detail-background`
> (`.detail-backdrop` + `.detail-shade`), with aligned `center 42%` object
> focus. Only those wrappers are named, plus the ready title logo. Tasks below
> are retained as the original implementation record; a follow-up commit on
> this branch implements the composite-layer scope and updated browser coverage.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move the Home spotlight backdrop and title logo into Details with native view-transition shared elements, while keeping the existing crossfade for every non-qualifying navigation.

**Architecture:** Split the Details backdrop into a dedicated image above its gradient, mark both screens' matching artwork data, and let `pageTransition` transiently attach `shared-backdrop` / `shared-title` view-transition names only when the Home hero and Details media match and both endpoints are visible. CSS supplies the 240ms shared motion; the existing 180ms page crossfade and all fallbacks stay unchanged.

**Tech Stack:** React 18, TypeScript, TanStack Query/Store, native View Transitions API, CSS, Playwright.

**Spec:** [2026-12-16-shared-home-details-transition-design.md](../specs/2026-12-16-shared-home-details-transition-design.md)

## Global Constraints

- Only Home ↔ Details navigations may use shared elements.
- Shared elements are only enabled when `homeMediaKey` equals the Details media key, both old and new elements exist, and both endpoints are visible.
- Poster-card expansion and any other route transitions are out of scope.
- Keep the existing `180ms` page crossfade, focus restoration, remembered scroll, same-task Back draining, interruption handling, reduced-motion bypass, and immediate fallback for unsupported/throwing `startViewTransition`.
- Do not claim physical TV acceptance; S90F validation remains a user check.
- Run checks from `package.json`; do not run `npm run build:tv` with deployment.

## Review Focus

- A backdrop pointing at a failed/missing image — must fall back without naming the broken image.
- A title logo that fails or has not reached `data-ready` — must leave only the backdrop shared, or use the plain crossfade.
- Opening a non-hero Details route or pressing Back after scrolling — must not name elements that are off-screen.
- Rapid same-task open/Back while a transition is pending — must drain history once and leave no transient `.vt-shared-*` classes.
- OS/app reduced motion and unsupported/throwing `startViewTransition` — must keep the existing immediate navigation path.

---

### Task 1: Dedicated Details backdrop image and shared artwork markers

**Files:**
- Modify: `src/features/home/HomePage.tsx` (SpotlightArt `.hero-backdrop`)
- Modify: `src/components/MediaTitle.tsx` (`.spotlight-logo`)
- Modify: `src/features/catalog/Details.tsx` (`.detail-background`)
- Modify: `src/styles/features-details.css` (`.detail-background`, new `.detail-backdrop`)
- Create: `tests/browser/shared-page-transition.spec.ts`

**Interfaces:**
- Consumes: existing `mediaKey(media)` from `src/types.ts`; existing `image(details.backdrop, "w1280")`.
- Produces: `.hero-backdrop[data-media]`, `.spotlight-logo[data-ready][data-media]`, and `.detail-backdrop[data-media]`; `pageTransition` can query these markers later.

- [x] **Step 1: Write the failing browser test for dedicated Details artwork**

Create `tests/browser/shared-page-transition.spec.ts` with a deterministic image route and this first test:

```ts
import { expect } from "@playwright/test";
import { test } from "./fixtures";

const svg = (width: number, height: number, fill: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${fill}"/></svg>`;

async function mockArtwork(
  page: import("@playwright/test").Page,
  fail: (url: string) => boolean = () => false,
) {
  await page.route("https://image.tmdb.org/**", (route) => {
    const url = route.request().url();
    if (fail(url)) return route.abort();
    const isBackdrop = url.includes("/w1280/");
    return route.fulfill({
      contentType: "image/svg+xml",
      body: svg(isBackdrop ? 1280 : 500, isBackdrop ? 720 : 170, isBackdrop ? "#243b55" : "#7b8fa3"),
    });
  });
}

test("Details paints the backdrop as a dedicated image inside the gradient wrapper", async ({
  page,
}) => {
  await mockArtwork(page);
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.keyboard.press("Enter");
  const backdrop = page.locator(".details-page .detail-backdrop");
  await expect(backdrop).toHaveCount(1);
  await expect(backdrop).toHaveAttribute("data-media", "movie:693134");
  await expect(backdrop).toHaveAttribute("src", /\/w1280\/o869RihWTdTyBcEZBjz0izvEsVf\.jpg$/);
  await expect(backdrop).toHaveCSS("object-fit", "cover");
  await expect(page.locator(".detail-background")).toHaveCSS("background-image", "none");
});
```

- [x] **Step 2: Run the new test and verify it fails for the missing `.detail-backdrop`**

Run: `npx playwright test tests/browser/shared-page-transition.spec.ts -g "dedicated image"` (or `npm run test:browser -- tests/browser/shared-page-transition.spec.ts -g "dedicated image"`).
Expected: FAIL — locator `.details-page .detail-backdrop` resolves to 0 elements before implementation.

- [x] **Step 3: Implement the dedicated Details image and media markers**

In `src/features/home/HomePage.tsx`, add `data-media={mediaKey(media)}` to the `.hero-backdrop` `<img>` only.

In `src/components/MediaTitle.tsx`, import `mediaKey` and add `data-media={mediaKey(media)}` to the `.spotlight-logo` `<img>`.

In `src/features/catalog/Details.tsx`, derive `const backdrop = image(details.backdrop, "w1280");` and replace the CSS background style on `.detail-background` with a child image:

```tsx
<div className="detail-background" aria-hidden="true">
  {backdrop && (
    <img
      className="detail-backdrop"
      src={backdrop}
      alt=""
      data-media={mediaKey(details)}
    />
  )}
</div>
```

In `src/styles/features-details.css`, keep the gradient overlay on `.detail-background:after` and add the image rule:

```css
.detail-background {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 67.5vh;
  overflow: hidden;
}
.detail-backdrop {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center top;
}
```

Leave the existing `.detail-background:after` layers intact, with `pointer-events: none` if needed so the image never blocks controls.

- [x] **Step 4: Run the new test and verify it passes**

Run: `npm run test:browser -- tests/browser/shared-page-transition.spec.ts -g "dedicated image"`.
Expected: PASS.

- [x] **Step 5: Commit Task 1**

```bash
git add src/features/home/HomePage.tsx src/components/MediaTitle.tsx src/features/catalog/Details.tsx src/styles/features-details.css tests/browser/shared-page-transition.spec.ts
git commit -m "feat: split Details backdrop image and mark shared artwork"
```

---

### Task 2: Share matching backdrop and logo through the Home/Details transition

**Files:**
- Modify: `src/app/pageTransition.ts`
- Modify: `src/App.tsx` (move `hero` above `navigationPorts.current`, pass its media key)
- Modify: `src/styles/features-shell.css` (shared-element names and 240ms motion)
- Modify: `tests/browser/shared-page-transition.spec.ts`

**Interfaces:**
- Consumes: `.hero-backdrop[data-media]`, `.detail-backdrop[data-media]`, `.spotlight-logo[data-ready][data-media]`.
- Produces: `pageTransition.run(from, to, update, enabled, homeMediaKey?)`; transient classes `.vt-shared-backdrop` / `.vt-shared-title`; view-transition names `shared-backdrop` / `shared-title`.

- [x] **Step 1: Write the failing shared-transition browser test**

Add the transition observer and helper to `tests/browser/shared-page-transition.spec.ts`:

```ts
async function observeTransitions(page: import("@playwright/test").Page) {
  await page.addInitScript(() => {
    const start = document.startViewTransition.bind(document);
    const state = window as unknown as {
      transitions: ViewTransition[];
      transitionReady: Promise<void>;
    };
    state.transitions = [];
    document.startViewTransition = ((update: () => void) => {
      const transition = start(update);
      state.transitions.push(transition);
      state.transitionReady = transition.ready;
      return transition;
    }) as typeof document.startViewTransition;
  });
}

async function holdTransition(page: import("@playwright/test").Page) {
  await page.evaluate(async () => {
    await (window as unknown as { transitionReady: Promise<void> })
      .transitionReady;
    document.getAnimations().forEach((animation) => animation.pause());
  });
  return page.evaluate(() =>
    document.getAnimations().map((animation) => ({
      duration: animation.effect?.getTiming().duration,
      frames: (animation.effect as KeyframeEffect).getKeyframes(),
    })),
  );
}

async function releaseTransitions(page: import("@playwright/test").Page) {
  await page.evaluate(async () => {
    document.getAnimations().forEach((animation) => animation.finish());
    await Promise.all(
      (
        window as unknown as { transitions: ViewTransition[] }
      ).transitions.map((transition) => transition.finished.catch(() => {})),
    );
  });
}
```

Add this test:

```ts
test("Home spotlight shares its backdrop and logo with Details and back", async ({
  page,
}) => {
  await mockArtwork(page);
  await observeTransitions(page);
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await expect(
    page.locator(".home-page .spotlight-logo[data-ready]"),
  ).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator(".details-page")).toHaveCount(1);
  await expect(
    page.locator(".details-page .detail-backdrop.vt-shared-backdrop"),
  ).toHaveCount(1);
  await expect(
    page.locator(".details-page .spotlight-logo.vt-shared-title"),
  ).toHaveCount(1);
  const animations = await holdTransition(page);
  expect(
    animations.some(
      (animation) =>
        animation.duration === 240 &&
        animation.frames.some((frame) => "transform" in frame),
    ),
  ).toBe(true);
  expect(animations.some((animation) => animation.duration === 180)).toBe(true);
  await releaseTransitions(page);
  await expect(page.locator(".vt-shared-backdrop, .vt-shared-title")).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(page.locator(".home-page")).toHaveCount(1);
  await holdTransition(page);
  await expect(
    page.locator(".home-page .hero-backdrop.vt-shared-backdrop"),
  ).toHaveCount(1);
  await expect(
    page.locator(".home-page .spotlight-logo.vt-shared-title"),
  ).toHaveCount(1);
  expect(await page.locator('[data-focus="hero-details"]').evaluate((el) => el === document.activeElement)).toBe(true);
  await releaseTransitions(page);
  await expect(page.locator(".vt-shared-backdrop, .vt-shared-title")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => (window as unknown as { transitions: unknown[] }).transitions.length,
    ),
  ).toBe(2);
});
```

- [x] **Step 2: Run the new test and verify it fails**

Run: `npm run test:browser -- tests/browser/shared-page-transition.spec.ts -g "shares its backdrop and logo"`.
Expected: FAIL — no `.vt-shared-backdrop` / `.vt-shared-title` elements exist.

- [x] **Step 3: Implement shared selection, marking, cleanup, and CSS motion**

In `src/app/pageTransition.ts`, import `mediaKey` from `../types`. Extend the transition callback with `homeMediaKey?: string` as the fifth argument.

Add helpers inside `createPageTransition`:

- `clearShared()` removes both transient classes from every `.vt-shared-backdrop, .vt-shared-title`.
- `onScreen(element)` returns false unless it is an `HTMLElement` with nonzero rect intersecting the viewport and computed visibility not `hidden`.
- Find the current route page root (`.home-page` or `.details-page`). For the shared title query `.spotlight-logo[data-ready]` with `data-media === key`; for Home backdrop query `.hero-backdrop`; for Details backdrop query `.detail-backdrop`.
- Compute `detailsRoute` as the Details route in the pair and `key = mediaKey(detailsRoute.media)`. Shared roles are eligible only when `homeMediaKey === key` and the old page element for that role is on screen.
- For a Details → Home destination, skip shared roles when the remembered Home scroll entry has nonzero `top` (find the scroll entry whose `id` contains `home-page` inside `to.memory?.scroll`). For Home → Details, the new Details page starts at top.
- Mark the old element(s) with `vt-shared-backdrop` / `vt-shared-title` before calling `document.startViewTransition(commit)`.
- Inside `commit`, after `flushSync(update)` and `restoreScroll`, find the new page's matching elements for the same roles only when `onScreen(newElement)` is true, then add the classes before returning. Marking happens synchronously after the DOM commit and before the browser's new-state capture.
- `finish()` must call `clearShared()` after draining `pending?.()`. Clear shared classes in the transition `finished` handler only when `active === transition`; clear in the `catch` path after `commit()` as well. If `startViewTransition` is unavailable or throws, preserve the existing immediate path.
- Keep all existing enabled/pair/reduced-motion checks and `pending` commit drain behavior unchanged.

In `src/App.tsx`, move `const hero = home.movies[0] ?? home.tv[0];` above `navigationPorts.current` (it currently appears later), then pass `hero ? mediaKey(hero) : undefined` as the fifth argument to `pageTransition.run(...)` inside the `transition` port. Remove the later duplicate declaration.

In `src/styles/features-shell.css`, add:

```css
.vt-shared-backdrop {
  view-transition-name: shared-backdrop;
}
.vt-shared-title {
  view-transition-name: shared-title;
}
::view-transition-group(shared-backdrop),
::view-transition-group(shared-title),
::view-transition-old(shared-backdrop),
::view-transition-new(shared-backdrop),
::view-transition-old(shared-title),
::view-transition-new(shared-title) {
  animation-duration: 240ms;
  animation-timing-function: cubic-bezier(0.2, 0, 0, 1);
}
```

Extend the existing `@media (prefers-reduced-motion: reduce)` block to include the shared group/old/new selectors with `animation: none`.

- [x] **Step 4: Run the new test and verify it passes**

Run: `npm run test:browser -- tests/browser/shared-page-transition.spec.ts -g "shares its backdrop and logo"`.
Expected: PASS, including forward/back shared classes, 240ms transform animations, focus restoration, and cleanup.

- [x] **Step 5: Commit Task 2**

```bash
git add src/app/pageTransition.ts src/App.tsx src/styles/features-shell.css tests/browser/shared-page-transition.spec.ts
git commit -m "feat: share Home spotlight backdrop and logo with Details"
```

---

### Task 3: Add guards, fallback coverage, and completion evidence

**Files:**
- Modify: `tests/browser/shared-page-transition.spec.ts`
- Modify: `tests/browser/page-transition.spec.ts` (cleanup assertion in same-task test)
- Modify: `docs/completed-work.md` (add completion evidence for this change)

**Interfaces:**
- Consumes: Task 2's `.vt-shared-*` classes, 240ms shared animations, and `homeMediaKey` matching.
- Produces: browser verification for skipped/partial sharing and cleanup; completion record.

- [x] **Step 1: Add failing guard tests**

Append these tests to `tests/browser/shared-page-transition.spec.ts` (using the helpers from Tasks 1–2):

```ts
test("a different-title card keeps the plain 180ms crossfade", async ({ page }) => {
  await mockArtwork(page);
  await observeTransitions(page);
  await page.goto("/");
  await expect(page.locator('[data-focus="home-movie:414906"]')).toBeVisible();
  await page.locator('[data-focus="home-movie:414906"]').click();
  await expect(page.locator(".details-page")).toHaveCount(1);
  await holdTransition(page);
  await expect(page.locator(".vt-shared-backdrop, .vt-shared-title")).toHaveCount(0);
  const animations = await page.evaluate(() =>
    document.getAnimations().map((animation) => animation.effect?.getTiming().duration),
  );
  expect(animations.every((duration) => duration === 180)).toBe(true);
  await releaseTransitions(page);
});

test("a scrolled Home skips shared elements on open and Back", async ({ page }) => {
  await mockArtwork(page);
  await observeTransitions(page);
  await page.goto("/");
  await page
    .locator(".home-page")
    .evaluate((el) => { el.scrollTop = 1000; });
  await expect(page.locator(".hero-backdrop")).not.toBeInViewport();
  await page
    .locator('[data-focus="home-movie:693134"]')
    .evaluate((el: HTMLElement) => el.click());
  await expect(page.locator(".details-page")).toHaveCount(1);
  await holdTransition(page);
  await expect(page.locator(".vt-shared-backdrop, .vt-shared-title")).toHaveCount(0);
  expect(
    await page.evaluate(() =>
      document
        .getAnimations()
        .map((animation) => animation.effect?.getTiming().duration),
    ),
  ).not.toContain(240);
  await releaseTransitions(page);

  await page.keyboard.press("Escape");
  await expect(page.locator(".home-page")).toHaveCount(1);
  await holdTransition(page);
  await expect(page.locator(".vt-shared-backdrop, .vt-shared-title")).toHaveCount(0);
  expect(await page.locator(".home-page").evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await releaseTransitions(page);
});

test("a failed logo leaves only the backdrop shared", async ({ page }) => {
  await mockArtwork(page, (url) => url.includes("/w500/eYvF1LhPKuoBxOAmWjFTAK7EPWl.png"));
  await observeTransitions(page);
  await page.goto("/");
  await expect(page.locator(".home-page .spotlight-logo[data-ready]")).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(page.locator(".details-page")).toHaveCount(1);
  await holdTransition(page);
  await expect(page.locator(".details-page .detail-backdrop.vt-shared-backdrop")).toHaveCount(1);
  await expect(page.locator(".vt-shared-title")).toHaveCount(0);
  await releaseTransitions(page);
});

test("a failed backdrop leaves only the logo shared", async ({ page }) => {
  await mockArtwork(page, (url) => url.includes("/w1280/o869RihWTdTyBcEZBjz0izvEsVf.jpg"));
  await observeTransitions(page);
  await page.goto("/");
  await expect(page.locator(".hero-poster")).toBeVisible();
  await expect(page.locator(".home-page .spotlight-logo[data-ready]")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator(".details-page")).toHaveCount(1);
  await holdTransition(page);
  await expect(page.locator(".vt-shared-backdrop")).toHaveCount(0);
  await expect(page.locator(".details-page .spotlight-logo.vt-shared-title")).toHaveCount(1);
  await releaseTransitions(page);
});
```

Add cleanup assertions to `tests/browser/page-transition.spec.ts` inside the existing `"same-task open and Back drains a pending capture without resurrecting Details"` test: after its `300ms` wait and after its final Back, assert `page.locator(".vt-shared-backdrop, .vt-shared-title")` has count `0`.

- [x] **Step 2: Run the guard tests against Task 2's implementation**

Run: `npm run test:browser -- tests/browser/shared-page-transition.spec.ts tests/browser/page-transition.spec.ts -g "different-title|scrolled Home|failed logo|failed backdrop|same-task open"`.
Expected: PASS if Task 2's guards are complete. If any guard fails, it is a missing/incorrect guard from Task 2 — implement the fix in Step 3 rather than weakening the test.

- [x] **Step 3: Implement any missing guards and fix failing assertions**

If Task 2 already covers a guard, keep the test and move on. Otherwise adjust `pageTransition.ts` only:
- Require old/new element visibility using the same `onScreen` helper and destination scroll check.
- Do not mark a role unless both the old and new element exist and are on screen.
- Clear both transient classes on `finish()`, transition completion, and catch/fallback.

Do not weaken the tests or remove assertions; make the implementation satisfy them.

- [x] **Step 4: Run the focused transition suite and full checks**

Run:
- `npm run test:browser -- tests/browser/shared-page-transition.spec.ts tests/browser/page-transition.spec.ts`
- `npm run check:types`
- `npm run lint`
- `npm run check:format`
- `npm test`

Expected: all browser transition tests pass; type check, lint, format, and unit tests exit 0. Record exact results in the completed-work record.

- [x] **Step 5: Add completion evidence to `docs/completed-work.md`**

Add `## Shared Home/Details backdrop and logo transition — 2026-12-16` with the implemented behavior, commands run, exit codes, and note that physical S90F acceptance remains a user check (do not mark it passed).

- [x] **Step 6: Commit Task 3**

```bash
git add tests/browser/shared-page-transition.spec.ts tests/browser/page-transition.spec.ts src/app/pageTransition.ts docs/completed-work.md
git commit -m "test: cover shared transition guards and record evidence"
```
