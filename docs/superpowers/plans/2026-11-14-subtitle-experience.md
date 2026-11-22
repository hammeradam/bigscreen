# Subtitle Experience Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan in this session.

**Goal:** Make subtitle tracks and OpenSubtitles discovery easy to navigate with a remote.
**Architecture:** Extract the subtitle dialog from PlayerModals; keep playback and native service contracts unchanged. Search owns its language/setup subviews and cancellation.
**Tech Stack:** React, TypeScript, existing CSS tokens, Playwright.
**Spec:** [Approved design](../specs/2026-11-14-subtitle-experience-design.md), approved by “implement, show screenshots when done”.

## Global constraints

No installation, new dependencies, appearance/timing controls or native service changes.
Keep existing working subtitles on failed replacement. Preserve unrelated workspace changes.
Open work remains in docs/backlog.md; this document records execution evidence.

## Review focus

Nested Back must exit only one screen. Regional language codes must survive initialization.
Long release labels must wrap. Busy controls must not strand focus. Downloaded tracks must not trigger provider claims.

## Execution

- [x] Task 1: Update browser tests for the direct language picker, nested Back, language variants, selected downloaded row and loading/error focus. RED: `npx playwright test tests/browser/opensubtitles.spec.ts --workers=1 --timeout=7000 --reporter=line` returned 7 expected failures and 1 pass (53.8s): missing language picker/variant preservation/readable result labels/loading focus.
- [x] Task 2: Extract SubtitleMenu.tsx; implement checked track rows and separate discovery. Rework OpenSubtitlesSearch.tsx with language/setup subviews, explicit request states, result hierarchy and focus recovery. Style only the subtitle-specific class names. Run subtitle browser regressions.
- [x] Task 3: Run types, lint, formatting, unit tests and production build. Review changes, capture screenshots of tracks, languages and results, and record exact evidence. Leave TV/provider acceptance in backlog.

## Decisions

Ruling: work in the existing feature checkout because the subtitle integration and
related player changes are unpublished workspace changes required by this task;
a fresh checkout would omit them. No unrelated edits will be reverted or committed.
Ruling: the user's explicit implementation request authorizes proceeding with
this plan without another approval checkpoint. No commit, push or install requested.

## Review and verification progress

- Initial green run: 14 subtitle browser tests passed (24.4s); 271 unit tests
  passed; types, lint, format and production build returned 0.
- Visual review found focused row text at 1.17:1 contrast because row backgrounds
  overrode the shared focus surface. Focus contrast regression reproduced it.
- Independent review found capped grid rows compress wrapped release labels;
  reproducing with real search-result rows, since provider track labels are
  bounded to 64 characters by streamReturn.
- Screenshot capture: shared preview snapshot timed out twice; switched to
  Playwright after those failures. Captures use actual components and fixture
  tracks/results, not live provider data. Final captures pending CSS fixes.

## Final evidence

All three tasks complete. Final subtitle browser command: 16 passed (26.9s).
`npm test`: 271 passed. `npm run check:types`, `npm run lint`,
`npm run check:format`, `npm run build` and `git diff --check`: exit 0.
The review's long-row finding and visual focus contrast finding are fixed and
covered by the final browser run. Three final PNGs captured and visually
inspected; [evidence and screenshots](../../reviews/2026-11-14-subtitle-experience.md).
No commit, push or installation performed. Physical/provider acceptance remains
in the single backlog; implementation work is complete.
