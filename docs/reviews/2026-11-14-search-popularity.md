# Search popularity ranking — 2026-11-14

Superseded on 2026-11-14 by [expanded search candidates](2026-11-14-search-candidates.md),
which retains popularity ranking and fixes the first-page candidate limit.

Implemented the user's request to put popular matching titles first.

TMDB multi-search supports query, language, adult filtering and page, but no
`sort_by` parameter. The shared catalog client now sorts returned movie and TV
matches by descending TMDB `popularity` before normalizing them. Equal scores
retain API order; absent or invalid scores become zero. People remain excluded.
This ranks the existing first page only; it does not fetch additional pages.

Reference: https://developer.themoviedb.org/reference/search-multi

## Verification

- `npx vitest run tests/catalog.test.ts`: first exited 1, with both new regression
  tests failing on the old API order; after implementation exited 0, 14 passed.
  Covers mixed movie/TV results, excluding people, popularity versus rating,
  stable ties, missing/null/string/negative/zero scores, and no unsupported sort
  parameter.
- `npx eslint src/data/schemas.ts src/lib/tmdb.ts tests/catalog.test.ts --max-warnings 0`:
  exit 0.
- `npx prettier --check src/data/schemas.ts src/lib/tmdb.ts tests/catalog.test.ts`:
  exit 0, all matched files use Prettier style.
- `npm test`: exit 1, 266 passed and one failed in the separate phone diagnostics
  work: `uses current TV mode to distinguish a closed provider from web fallback`.
- `npm run check:types`: exit 1, TS2554 at
  `tests/phone-diagnostics.test.ts:116–117`: expected 1–2 arguments, got 3.
- `npm run build`: exit 1, blocked by the same diagnostics TypeScript errors.
- `git diff --check`: exit 0.

The two source files and catalog tests had no prior working changes. Existing
unrelated workspace changes were preserved. No physical TV/provider checks were
performed or claimed. Completed search work is recorded here; diagnostics
failures remain attached to the existing companion-diagnostics backlog item.
