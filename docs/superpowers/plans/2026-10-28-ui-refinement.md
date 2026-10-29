# CineSphere UI Refinement Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make discovery clearer and search easier with both a TV remote and keyboard.
**Architecture:** Refine existing components and shared styles without changing catalog or playback ownership.
**Tech Stack:** React, TypeScript, CSS, Playwright, Vitest.
**Spec:** docs/superpowers/specs/2026-10-28-ui-refinement.md

## Global constraints
- No new dependencies or playback changes.
- Preserve existing uncommitted work and Chromium 76 compatibility.
- Preserve remote focus identifiers, one-level Back and reduced-motion support.

## Review focus
- Physical keyboard input, clearing and no-result queries.
- Remote keyboard reopening, including the accented-key layout.
- Selected filters distinguish state from focus.
- First shelf discovery and focus rings at 1080p and 4K.
- Missing artwork and long titles retain readable layout.

## Tasks
- [x] Add browser regressions for typed search, keyboard reopening and selected filters; verify the missing typed-search behavior before changes.
- [x] Update Search.tsx with an accessible controlled input, result count and robust keyboard reopening. Keep remote typing and Back unchanged.
- [x] Update App.tsx and UI.tsx with readable branding, active utility navigation, featured context, accessible filters and resume labels.
- [x] Refine styles.css: compact hero, warm accent, shelf/card focus spacing, readable secondary text and interactive hover states.
- [x] Run unit tests, production build and browser tests; inspect screenshots at 1080p and 4K.

## Execution record
Working in the supplied checkout to retain the user's existing catalog work. No commits or deployment requested.

Validation: production build passed; all 28 Playwright browser tests passed, including 1080p/4K scaling and playback regressions. Visual screenshots inspected at both resolutions. Independent scoped code review found no actionable issues. Unit suite: 17 passed, 1 failed in the pre-existing untracked tests/catalog.test.ts, whose expected science-fiction list excludes three existing catalog entries. No changes made to that test or catalog work.

Ruling: use the existing checkout so the user's unfinished catalog work remains available. Retained poster aspect ratio by removing the decorative border after the scaling tests detected distortion. Physical Samsung hardware was not tested.

## Follow-up: header spacing
User feedback identified focus outlines crowded against header edges. Added proportional vertical padding that leaves at least 11 CSS pixels beyond each outline at 1080p (22 at 4K). Added regression coverage for every header control; confirmed both new tests failed before the fix. Also improved genre and season strip focus clearance and horizontal overflow, episode strip alignment, and two-line card titles with aligned metadata. Build and visual inspection passed.

## Follow-up: upward navigation
Reproduced premature header focus from scrolled Home and Movies pages. The spatial algorithm ranked the fixed header by viewport distance, allowing it to outrank preceding content. Up now excludes topbar candidates while a scrollable ancestor is below its top; if no earlier content control exists, it reveals the top while retaining focus. A subsequent Up can enter the header. Modal navigation stays scoped as before. Added Home and Movies regressions at 1080p/4K and an explicit first-control fallback check. Remote unit tests (3) and production build passed.
