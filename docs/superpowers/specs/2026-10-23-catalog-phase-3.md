# Phase 3: catalog filtering and sorting

Authorized: implement phase 3 and document the remaining phases. Retain React, IndexedDB, Chromium 76, no new dependencies.

## Behavior

Movies and TV browse expose every genre from TMDB's type-specific, localized genre list. Genre choices are independent of loaded titles. Starter mode derives its choices from the complete starter collection. All genres clears the genre constraint.

Sort choices: Popular (default), Newest, Oldest, Highest rated. Live queries use popularity.desc, primary_release_date.desc/asc for movies, first_air_date.desc/asc for series, and vote_average.desc. Highest rated applies no hidden minimum vote threshold. Starter Popular retains curated order; year/rating sorts place missing values last and preserve ties.

Use two labeled horizontal rows of ordinary remote-focusable buttons, with aria-pressed selection. Rows scroll horizontally so all genres remain reachable without filling the TV screen. Keep filters visible during loading and errors.

Changing type, language or connection resets browse state. Changing genre/sort clears old results and requests page 1 in one state transition. More titles appends only the next successful page; failed pages remain retryable and cannot be skipped. Ignore stale responses. Genre-list failure has a separate retry and does not block All genres browsing. Empty results and request errors are distinct states. At TMDB's 500-page limit, stop pagination.

## Implementation choice

Extract Browse from App into its own component to contain query/pagination state. Extend CatalogClient.discover(type, page, options) and add genres(type). Keep the existing request cache, whose query-string key already distinguishes filters/sorts/pages. No broader router or cache rewrite in phase 3.

Alternatives: filtering already-loaded titles is incomplete; downloading the entire catalog is wasteful. Server-side filtering and sorting is selected, with local equivalents for starter data.

## Acceptance

Tests must show genres absent from page 1 still produce results, movie/TV sort mapping, page reset and retained filters on pagination/retry, stale-response isolation, starter sorting, all genres reachable by remote, and a usable genre-list failure state.

## API references

- https://developer.themoviedb.org/reference/discover-movie
- https://developer.themoviedb.org/reference/discover-tv
- https://developer.themoviedb.org/reference/genre-movie-list
- https://developer.themoviedb.org/reference/genre-tv-list
