# OpenSubtitles Implementation Plan

> Execute inline using superpowers:executing-plans. User approved design and implementation with “do it”.

**Goal:** Find and activate OpenSubtitles tracks alongside existing subtitles.
**Architecture:** Native private service behind protected `/tv/opensubtitles/*` routes; React subtitle menu searches and loads selected files into session Blob tracks.
**Tech Stack:** C#, HttpClient, React, TypeScript, Playwright, native HTTP fixtures.
**Spec:** [Approved design](../specs/2026-11-14-opensubtitles-design.md).

## Constraints and review focus

Keep existing workspace changes; use a feature branch because unpublished player changes are dependencies. No automatic search/download. Credentials stay native, outside diagnostics and browser persistence. Preserve current track on failure. Reject unbounded responses and untrusted download URLs. Validate episode metadata and stale searches, restore focus after Back, allow searching with no tracks.

## Execution

1. **Complete** (`npm run test:native`: 1069 Direct HTTP + 37 policy checks passed). Native service — create `Host/OpenSubtitlesService.cs`, protected routes in `RemoteServer.cs`, test `OpenSubtitlesCases.cs`. Interface: status/configure/search/download/disconnect; JSON camelCase. Test metadata, quotas, secret persistence, bounded downloads and SRT conversion first, observe failure, implement and rerun native tests.
2. **Complete** (final full browser phase: 209 passed). Player flow — create `src/lib/openSubtitles.ts`, `OpenSubtitlesSearch.tsx` and native setup form. Modify Player, PlayerControls, PlayerModals and useTitleSubtitles. Test always-available menu, existing track, search selection, Off, setup and failure/Back with Playwright first. API returns `{results:[{fileId,language,label}]}` and `{text}`; hook activates downloaded WebVTT using session Blob URLs.
3. **Complete** (`npm run check` exited 0: 268 unit, 209 browser, 60 Direct-host, 1069 HTTP, 37 policy checks; Tizen Release build exited 0 with zero warnings/errors). Verification and documentation — run type/lint/format, unit tests, browser/Direct tests and native checks. Review changed code and record exact evidence. Move implementation out of backlog; retain explicit provider/TV acceptance work pending user sign-off.

Progress is recorded in the single ordered work item 21 in docs/backlog.md and in the implementation review record, not a competing open-work list.

Completed 2026-11-14. Final evidence and resolved review findings are in [implementation record](../../reviews/2026-11-14-opensubtitles.md). Real-provider/physical-TV acceptance remains item 21 in the backlog.

2026-11-14 follow-up repair complete: canonicalize movie/episode queries to avoid provider HTTP 301 rejection. Native regression failed before the fix, then `npm run test:native` passed 1073 HTTP + 37 policy checks. Signed build `955f73128d18a1a1` installed/launched and verified; live native search returned 36 results with the retained API key. See the implementation record. Physical acceptance remains backlog item 21.

2026-11-14 download repair: request provider-supported `webvtt` instead of `vtt`. Request-body regression observed failing then passing; native suite passed 1074 HTTP + 37 policy checks. Build `41d4b2cd4ea78999` installed/launched and verified. Real download converted successfully and Chromium parsed 1081 cues. Focused browser suite passed all 4 tests; physical acceptance remains backlog item 21. Download repair complete.
