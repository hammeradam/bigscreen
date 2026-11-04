# Catalog navigation limits — 2026-11-04

Measurement for [Task 11](../superpowers/plans/2026-11-01-code-quality-improvement.md#task-11-bound-long-session-rendering-using-measured-navigation-costs)
of the 2026-11-01 code-quality plan.

## Method

`tests/browser/catalog-limits.spec.ts` serves 20 mocked titles per page with 60
pages available, loads 1, 10 and 50 pages through the real More titles button,
then dispatches 30 arrow-key events from the first card. Each sample is the
synchronous `keydown` handler duration: geometry over every focusable element,
focus transfer and scroll adjustment. The test also records the number of
`.catalog-grid .media-card` elements.

This measures the **DOM handler**, not native key delivery. Native dispatch
latency needs the TV and is not part of this run.

Environment: macOS desktop, Playwright Chromium (Chromium 156), 1920×1080 and
3840×2160 viewports, mocked TMDB responses. Build: commit `4db928e` plus the
measurement harness and `pagination.ts` extraction.

Raw output: `artifacts/catalog-limits-1x.json` and
`artifacts/catalog-limits-2x.json`.

## Results

| Viewport | Loaded pages | Rendered cards | p50 | p95 |
| --- | --- | --- | --- | --- |
| 1920×1080 | 1 | 20 | 0.3 ms | 0.5 ms |
| 1920×1080 | 10 | 200 | 0.6 ms | 0.8 ms |
| 1920×1080 | 50 | 1000 | 2.5 ms | 3.4 ms |
| 3840×2160 | 1 | 20 | 0.4 ms | 0.6 ms |
| 3840×2160 | 10 | 200 | 0.7 ms | 1.1 ms |
| 3840×2160 | 50 | 1000 | 2.7 ms | 3.1 ms |

## Decision

- The **50 ms p95 navigation guardrail is met by a wide margin** on desktop, even
  with 1000 cards. The user-facing symptom the guardrail targets does not appear
  in this environment.
- The **90 rendered-card trigger is exceeded from 10 pages onward**. That number
  was a proxy for rendering and memory cost on the TV, not a navigation limit in
  itself.
- Desktop Chromium is much faster than the 32-bit Tizen 9 target, so this run
  cannot accept or reject the TV guardrail.

**Keep the simpler full render for now.** Do not add row windowing until the
same measurement is taken on the TV. Windowing changes focus geometry, scroll
restoration and Back restoration, and the measured navigation cost does not
justify that risk yet. The follow-up is tracked in the
[open backlog](../backlog.md): measure on the TV, then add a row window only if
the TV p95 or the card-count trigger still demands it.

The prefetch rule now lives in `src/features/catalog/pagination.ts`
(`shouldPrefetch`) with unit coverage in `tests/pagination.test.ts`. Existing
browser coverage already exercises a partial final row, one request in flight,
final-page stop, retry on the same page and selection preservation.
