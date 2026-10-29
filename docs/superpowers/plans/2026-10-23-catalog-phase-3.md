# Catalog Phase 3 Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans task-by-task.

**Goal:** Filter the complete catalog and sort by popularity, year or rating.
**Architecture:** Typed discovery options in CatalogClient; extracted Browse component owns one query and successful-page cursor, with isolated genre-list state.
**Tech Stack:** React, TypeScript, IndexedDB, Vitest, Playwright.
**Spec:** ../specs/2026-10-23-catalog-phase-3.md

## Global constraints

- Chromium 76, no new dependencies, no live credentials or TV installation.
- Preserve phase 1 behavior; keep this change scoped to browsing.

## Review focus

- Filter changes while an older page is pending must never mix results.
- Failed page requests must not advance the successful cursor.
- Genre endpoint failure must not block general browsing.
- Movie and TV date fields differ; missing starter metadata sorts last.
- Twenty genre buttons must remain reachable with a remote at 1080p/4K.

## Task 1: Catalog contract

Files: src/lib/tmdb.ts, tests/catalog.test.ts.
Interfaces: Genre {id: number; name: string}; DiscoverOptions {genre?: number; sort?: "popular" | "newest" | "oldest" | "rating"}; genres(type): Promise<Genre[]>; discover(type, page=1, options={}): Promise<{items: Media[]; more: boolean}>.
- [ ] Add tests for typed genre queries, movie/TV sorts, filter/page query parameters, preview filtering/sorting and pagination cap.
- [ ] Observe failures; implement the client contract; rerun unit suite.

## Task 2: Browse UI and pagination

Files: src/components/Browse.tsx (new), src/App.tsx, src/styles.css, tests/browser/browse.spec.ts.
Consumes Task 1 interfaces. Key Browse by type, language and token; query changes atomically reset items/page; successful page is advanced only after response.
- [ ] Add browser tests for full genre selection, remote access, sorting, filter reset, retry without skipping pages, late responses and genre-list errors.
- [ ] Observe failures; extract Browse and add horizontal controls and query state.
- [ ] Run browser tests, full suites and production build; independent review.

## Task 3: Documentation

Files: docs/improvement-roadmap.md, README.md, phase 2 and phase 4 specs/plans.
- [ ] Detail remaining phases with scoped files, behavior decisions, acceptance tests and execution order.
- [ ] Record phase 3 verification and link all plans from the roadmap.

## Execution ledger

Ruling: User directly authorized implementation; proceed with the stated sorting defaults and document them, without another approval round.
Ruling: Reuse the current checkout on codex/catalog-phase-3; baseline was clean with phase 1 committed.
