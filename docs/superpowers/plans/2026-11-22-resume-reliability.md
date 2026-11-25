# Resume reliability implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan. Open repository work remains ordered only in docs/backlog.md.

**Goal:** Repair the three failures in the [investigation](../../reviews/2026-11-22-continue-watching-investigation.md).

**Architecture:** Keep an attempt's intended resume position separate from live progress. Confirm an observed seek before saving samples; retry ignored seeks for at most 10 seconds, then show a retryable error without destroying saved progress. Reset before engine reload. Parse the provider-specific timestamp in native fallback.

**Tech stack:** React/TypeScript, HLS.js, Playwright, C# native host fixtures.

**Scope/design:** User approved fixing the investigated failures and previously requested no input. Continue/Start over retain their existing semantics. Retrying resumes from the latest confirmed position, even after Start over. No new dependencies, UI redesign, TV installation, or physical acceptance.

**Workspace ruling (superseded 2026-11-23):** Initial work ran in the existing feature checkout with prior playback dependencies. When AGENTS.md changed to require a dedicated worktree, this task moved to `fix/continue-watching-resume` on base `3ef9340`. The scoped repair preserves the base's unrelated behavior and includes independent HLS fixtures; other work remains in the original checkout.

## Review focus

- Zero/start-over target and seeks ignored or thrown by the engine.
- Retry before first confirmation, after playback advances, and after Start over.
- Early zero samples, repeated metadata and unmount while confirmation is pending.
- Bounded failure preserves the old saved point and offers Retry.
- Vidy progress=0, malformed/out-of-range timestamps, existing VidSrc/VidLink startAt behavior.

## Task 1: Browser playback resume lifecycle

Files: useVideoPlayback.ts, Player.tsx, vidy-resume.spec.ts; a small focused helper/test only if needed.

- [x] Remove expected-failure annotations and run Vidy resume tests; confirm ignored seek and retry fail.
- [x] Snapshot the initial target; preserve last confirmed progress across retry; reset persistence before reload. Confirm via media events/timer, retry boundedly, fail visibly without publishing startup progress. Keep cleanup and ordinary playback intact.
- [x] Add regressions for permanently ignored seek, retry after Start over and repeated metadata. Run focused browser tests and npm test.

## Task 2: Provider fallback timestamp and final verification

Files: HostController.cs, HostCases.cs, backlog and investigation/repair records.

- [x] Add native fixture coverage for Vidy progress and Start over; observe red.
- [x] Read progress only for Vidy and startAt for other providers, preserving validation and confirmation behavior. Verify native fixtures green.
- [x] Run types, lint, formatting, build, related browser suites, unit and native tests. Request an independent scoped review; fix material findings.
- [x] Update evidence/backlog, stage scoped changes, inspect staged diff and commit locally. Keep TV/provider acceptance open.

## Evidence and execution ledger

Started 2026-11-22; investigation already supplies root-cause evidence. No repeated requirements interview: the user explicitly requested autonomous work.

Task 1 complete: initial browser RED run exited 1 (2 failed: unapplied seek
received 4.871197 instead of >=8; retry saved 0). New helper tests failed 5/5
with the interface stub, then passed 5/5 after implementation. Browser expanded
run exited 0, 31 passed; npm test exited 0 (see final record for counts).

Task 2 native RED: initial npm run test:native was terminated (137). Rerun via
.local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj --no-restore
failed on “www.vidy.st resume seeks before accepting startup progress”. After
provider-specific parsing, npm run test:native exited 0: 1097 integration and
37 policy checks. Existing NetworkDeviceControls.cs CS8602 warning remains.

Ruling: retries use the latest confirmed sample, including sessions originally
started with Start over, because retrying a network error should preserve the
position already reached. This avoids reapplying restart=0 on every reload.

Independent review completed: two important findings reproduced RED and fixed
(near-end retry and optimistic setter echo); minor seeking-test setup improved.
Final npm test: 287/287. Final related browser run: 51/51. Native: 1097+37.
Types, scoped ESLint/Prettier and build exit 0. Exact commands are in
[the repair record](../../reviews/2026-11-22-resume-reliability-fix.md).
No physical/provider acceptance inferred. No deferred review findings.

Final isolated verification 2026-11-23: `npm test` 253/253 (46 files),
`npm run test:native` 1016 integration + 37 policy checks, targeted
`npm run test:browser` 32/32. `npm run check:types`, `npm run lint`,
`npm run check:format` and `npm run build` all exited 0. Counts above this
paragraph are historical shared-checkout results, not the standalone branch.
Physical acceptance remains backlog #1 and #15 in this base.

Final handoff: evidence and backlog reconciled, scoped diff reviewed, local commit created after all recorded checks. No merge, push or installation.
