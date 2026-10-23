# Playback Phase 1 Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement task-by-task.

**Goal:** Make resume accurate and external playback recoverable.
**Architecture:** Targeted App resume helper and explicit options callback; shared web-player shell with provider wrappers. Existing storage schema and provider routing remain.
**Tech Stack:** React, TypeScript, IndexedDB, Playwright, Vitest.
**Spec:** ../specs/2026-10-23-playback-phase-1.md

## Global Constraints

- Chromium 76 build target; no new dependencies.
- Preserve existing in-progress changes; no TV installation or publishing.
- No invented cross-origin progress protocol.

## Review Focus

- Missing or invalid saved source must lead to editable fallback.
- Native history must not imply resume in either external provider.
- Hidden external playback must not continue or restart automatically.
- A stalled provider must leave reload/native fallback reachable.
- Source editing and Start over must remain reachable after direct resume.

## Task 1: Native resume and labels

Files: src/App.tsx, src/components/Details.tsx, tests/browser/playback-regressions.spec.ts.
Interface: Details receives options(media: Media, episode?: Episode); App resumeNative(media, episode?) selects saved source or opens editor.
- [x] Add regression tests for direct Continue Watching, provider-aware labels and missing/invalid source fallback.
- [x] Run targeted tests and observe expected failures.
- [x] Implement direct resume with URL validation; pass provider-aware external flag and explicit options callback.
- [x] Run targeted tests; verify edit/start-over still works.

## Task 2: Shared external recovery

Files: src/components/WebPlayer.tsx (new), EmbeddedPlayer.tsx, ExternalPlayer.tsx, src/App.tsx, tests/browser/playback-regressions.spec.ts.
Interface: WebPlayer takes media, episode?, url, provider, back, native; wrappers retain provider URL building.
- [x] Add both-provider tests for initial focus, slow status, hide/reload and native fallback.
- [x] Run tests and observe missing Cinezo behaviors.
- [x] Extract existing VidSrc shell, parameterize provider and selectors, remove duplicate Back listeners, add Cinezo native callback and correct initial focus.
- [x] Run focused tests and full unit/browser suites, plus production build.

## Delivery

- [x] Update README and roadmap status; review diff and record verification.
- Leave changes uncommitted for review because this work builds on mixed staged/unstaged user changes.

## Execution ledger

Ruling: Work on a new branch in the current checkout to preserve the user's mixed staged/unstaged baseline; creating a clean worktree would omit the reviewed implementation.
Ruling: User's “start implementing phase 1” authorizes execution of the previously proposed first pass; proceed inline without a second approval round.
Pre-flight: Task 2 consumes Task 1's configureNative options path, not its direct-resume helper, so fallback opens an editor intentionally.


## Completion evidence — 2026-10-23

- Task 1 complete: tests first reproduced Cinezo's false Resume label and both direct native launch failures; focused suite passed after implementation. Missing/invalid source editor behavior remained covered.
- Task 2 complete: tests first reproduced Cinezo's absent recovery controls and VidSrc's missing reload focus after suspension; both providers now pass shared lifecycle tests.
- Independent scoped review: no actionable new regressions. Review identified a timestamp assertion gap, addressed with controlled long-form metadata on a real video element and a byte-range fixture response. Tests assert resume to 2 seconds and Start over to 0; deliberately changing direct resume to restart made the assertion fail, then the original implementation was restored.
- Final verification: npm test (9 passed), npm run build (TypeScript and production build passed), npm run test:browser (26 passed), git diff --check (passed).
- Browser tests mock third-party pages and visibility changes. Physical Samsung remote behavior inside cross-origin iframes and live provider availability remain unverified.
- Branch: codex/playback-phase-1. Changes remain uncommitted, preserving the user's existing staged/unstaged work.
