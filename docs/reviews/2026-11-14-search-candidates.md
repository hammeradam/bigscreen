# Expanded search candidates — 2026-11-14

Completed the search candidate repair after the user reported “tro” missing Troy.
The earlier popularity sort only covered the first multi-search page. It could
reorder returned matches but could not recover a title outside that page.

Read-only public TMDB searches reproduced whole-word matches ahead of prefix
matches: the movie search for “tro” in English put Troy on page 4; searching
“troy” found it immediately. These are website observations, not authenticated
API or physical-TV acceptance. References:
[TMDB movie search, page 4](https://www.themoviedb.org/search/movie?query=tro&language=en-US&page=4),
[search API](https://developer.themoviedb.org/reference/search-movie).

The TV catalog client now fetches movie and TV search independently, reads up
to five pages per type, removes duplicate type/ID pairs and sorts the combined
candidates by descending popularity. Endpoint type is assigned explicitly
because type-specific responses need not include media_type. Language, adult
filtering and cancellation are retained. Subsequent pages load concurrently.
The bound is ten requests and normally up to 200 candidates; this is not an
exhaustive catalog search. Equal popularity retains movie-before-TV page order.
Any required-page failure uses the existing retry/error UI rather than silently
presenting partial results. Persisted catalog version was bumped to invalidate
old incomplete searches. The separate native phone catalog is outside this TV
search repair and retains its existing behavior.

Verification:

- `npx vitest run tests/catalog.test.ts`: regression first failed (14 passed,
  one failed), expected Troy but received first-page Tro; after implementation
  exit 0, 15 passed. Covers page-4 prefix retrieval, request bounds, deduplication,
  endpoint type, popularity versus rating, stable ties and invalid scores.
- `npm test`: exit 0, 49 files / 269 tests passed after all changes.
- `npm run check:types`: exit 0 after replacing a test helper's unsupported
  Array.at usage with pop.
- `npx playwright test tests/browser/remember-place.spec.ts tests/browser/connection-regressions.spec.ts tests/browser/ui-refinement.spec.ts`:
  exit 0, 25 passed, including replacement-query cancellation and Back restoration.
- `npm run build`: exit 0; existing bundle-size warning remains.
- `npx eslint src/lib/tmdb.ts src/data/catalogPersistence.ts tests/catalog.test.ts tests/catalog-persistence.test.ts tests/browser/remember-place.spec.ts tests/browser/connection-regressions.spec.ts --max-warnings 0`:
  exit 0.
- `npx prettier --check src/lib/tmdb.ts src/data/catalogPersistence.ts tests/catalog.test.ts tests/catalog-persistence.test.ts tests/browser/remember-place.spec.ts tests/browser/connection-regressions.spec.ts`:
  exit 0, all matched files formatted.
- `git diff --check`: exit 0.

Existing unrelated working changes were preserved. No package was installed.
`sdb devices` exited 0 and listed no devices. Physical acceptance remains
backlog item 22; automated fixtures do not establish live API ranking or user
sign-off on the TV.
