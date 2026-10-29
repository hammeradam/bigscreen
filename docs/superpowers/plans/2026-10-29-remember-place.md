# Remember your place

Preserve the browsing context when opening a title and returning with Back: search query, on-screen keyboard state, results, selected genre/sort, all successfully loaded pages, vertical and horizontal scroll offsets, and focused card. Memory belongs to the existing route history, stays in RAM, and is discarded by explicit tab navigation/reload or a changed CatalogClient (connection/language). No storage schema changes.

Implementation: typed route memory passed into Browse/Search; state snapshots restored synchronously so existing focus restoration finds the card immediately. Save scroll offsets at navigation and restore after focusing with preventScroll. Successful pagination is preserved without re-fetching pages; unfinished requests do not overwrite an inactive page.

- Add regressions for search return, paginated filtered browsing, Home shelf scrolling, and connection-context invalidation.
- Implement typed snapshots and scroll capture/restore, with bounded lifetime in route history.
- Run targeted tests, full unit/browser/build verification, and independent read-only review.

Completed: route snapshots, stable shelf scroll identities, layout-change focus visibility, and explicit tab reset. Independent review identified the changing-shelf and active-tab cases; both now have regression coverage. Validation: 21 unit tests, 55 browser tests, production build, and git diff whitespace check pass. Physical TV validation remains outstanding.
