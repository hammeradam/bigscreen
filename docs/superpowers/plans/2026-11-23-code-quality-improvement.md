# Code quality improvement implementation plan

> **For agentic workers:** use `superpowers:executing-plans` for inline execution,
> or `superpowers:subagent-driven-development` if the user chooses delegation.
> Implementation authorized by the user on 2026-11-23.

**Goal:** make recovery, asynchronous intent and cross-runtime contracts reliable,
then reduce the cost of safely changing the TV, phone and native host.

**Architecture:** retain React, TanStack Query/Store, Zod, IndexedDB, the native
host ports and the single WebView. Strengthen existing ownership boundaries and
extract cohesive collaborators only after behavior is covered.

**Tech stack:** React 18, TypeScript/Vite, .NET 6/Tizen, Node/SQLite, Vitest and
Playwright, using the currently locked dependencies.

**Spec:** [2026-11-23 codebase review](../../reviews/2026-11-23-codebase-review.md).

**Status:** A–K implemented. Evidence is archived under
[completed codebase remediation](../../completed-work.md#codebase-quality-remediation).
The existing backlog tracks resume repair (#29), playback overlay investigation
(#20), physical performance (#2), reminder deployment (#10), and phone/TV acceptance (#1).

## Constraints

- Work in a dedicated worktree; inspect current status and relevant diffs first.
- Re-read the current branch and other completed fixes before implementation:
  this review is pinned to `e167e51`, and multiple related worktrees exist.
- Preserve protocol/storage compatibility, provider restrictions, launch IDs,
  native UI thread affinity, cursor timing, focus restoration and one WebView.
- Preserve local-first behavior and commit-before-UI durable mutations.
- Never log credentials, raw provider addresses, subtitle contents or user input.
- Use package scripts as check entry points; no dependency upgrades or global
  formatting in reliability commits. No deployment without user authorization.
- Physical acceptance requires explicit user sign-off; desktop tests cannot
  close device/provider acceptance tasks.

## Execution and review focus

Recommended sequence: A–C first, D–H next, then I–K. These are subordinate slices
of #30, not new independently prioritized backlog entries. The existing resume
repair (#29) and fatal-overlay investigation (#20) should be coordinated before
player lifecycle changes. Approximate effort: A/B small; C–H medium; I several
small extraction commits; J/K medium. Plan in reviewable slices, not one large
refactor; estimates exclude physical acceptance and provider investigation.

The most important cases are: host sleep with a remembered phone (A); response
headers followed by no body (B); navigation/replacement while resolving a cast
(C); network silence/partial frames/stream saturation (D); malformed or older
wire payloads (E); mixed stale reminder revisions and lease loss during fetch
(F/G); repeated progress writes without watched-state changes (H). Each has
explicit tests below. R9's observed subtitle failure must be diagnosed before
calling the overall browser baseline green (J).

## A. Preserve remembered phones across host sleep — P1, R1

**Files:** `native/CineSphere.Direct/Remote/RemoteSession.cs`,
`native/CineSphere.Direct/RemoteServer.cs`, `src/phone/core/stream.ts`,
`src/phone/useRemote.ts`; tests in `native/direct-tests/SessionCases.cs`,
`tests/phone-stream.test.ts`, `tests/direct/phone.spec.ts`.

**Contract:** replace ambiguous null snapshot state with an explicit stream
availability result (`active`, `sleeping`, `revoked`) plus snapshot/version.
Keep the existing `state`, `sleeping`, `revoked` event names. Sleep is retryable
503 semantics; invalidation is 401 semantics. Only invalidation clears bearer.

- [x] Add native HTTP regression: pair, open SSE, suspend; assert sleeping rather
      than revoked, then resume and authorize the same token. Separate test forgets
      the phone and asserts revoked plus rejection of its old token.
- [x] Add phone regression asserting sleep retains local storage and reconnects;
      revocation clears it. Verify both tests fail for the reviewed behavior.
- [x] Implement availability distinction and client cleanup/reconnect handling.
- [x] Run `npm test -- tests/phone-stream.test.ts tests/phone-state.test.ts`,
      `npm run test:native`, `npm run test:direct`, plus TS checks below. Commit.
      Record physical pause/wake acceptance separately; do not claim it from mocks.

**Evidence (2026-11-23):** native sleep regression RED (exit 1, revoked), then
`DOTNET_BIN="/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet" npm run test:native`
GREEN (1091 HTTP + 37 policy checks); same SDK with `CI=true npm run test:direct`
exit 0, 61 tests. Phone sleep behavior already existed and is now characterized
through the real phone controller; types/lint/format and unit suite passed.
Physical pause/wake acceptance remains pending.

## B. Keep request ownership through body decoding — P1, R2

**Files:** `src/platform/directTransport.ts`, `tests/direct-transport.test.ts`.
Audit equivalent raw fetch callers separately; do not conflate different timeout
implementations or combine unrelated endpoint behavior changes.

**Contract:** preserve `directRequest<T>(path, body?, options): Promise<T>`;
`timeoutMs` and `signal` cover successful body decoding, not just headers.
Caller abort remains distinct from timeout. Preserve 204 and existing errors.

- [x] Add a Response backed by an abort-aware ReadableStream whose headers arrive
      but body never completes. Advance fake time to the existing deadline and assert
      `DirectRequestError`; test caller abort during body read and malformed JSON.
- [x] Await body decoding inside the protected try/finally; keep cleanup exactly
      once. Verify no timer/listener remains on normal success, failure or 204.
- [x] Run `npm test -- tests/direct-transport.test.ts`, TS checks, and relevant
      Direct polling browser coverage via `npm run test:direct`. Commit separately.

**Evidence:** reused scoped fix from `02e4ecd`; its three body-stage regressions
failed before implementation, then passed. `npm test` passed 284 tests before
starting C/D; focused transport/phone tests passed 23 tests including JSON/204
cleanup. Types/lint/format passed; shared A/B Direct run passed 61 tests.

## C. Own cast and return preparation before catalog awaits — P1, R3

**Files:** extract `src/app/externalPlaybackIntent.ts` and
`src/app/useExternalPlaybackIntent.ts` from `src/App.tsx`; preserve
`src/features/playback/store.ts` as playback-state authority. Tests:
`tests/external-playback-intent.test.ts`, `tests/browser/review-fixes.spec.ts`,
`tests/direct/phone.spec.ts`.

**Interface:** `createExternalPlaybackIntent(ports)` exposes
`resolve(command: RemoteCommand): Promise<void>` and `cancel(): void`.
Ports provide details/season resolution, `navigationGeneration(): number`,
current playback preferences/progress, navigation/play actions and reporting.
One operation token owns the complete resolve; no new global store is needed.
The hook binds disposal and navigation/replacement invalidation.

- [x] Delay details/season independently. Assert Back, Settings, another play,
      disposal or newer intent prevents old navigation, playback and error reporting.
      Assert a valid intent still resolves the selected episode and resume choice.
- [x] Move cast and initial-next resolution behind that owner; check ownership
      after every await and immediately before each external/UI side effect.
- [x] Keep explicit sequential remote Back commands working; test a local input
      while remote cast resolution is pending, not just two queued phone commands.
- [x] Run `npm test -- tests/external-playback-intent.test.ts tests/playback-session.test.ts`,
      `npm run test:browser -- tests/browser/review-fixes.spec.ts`,
      `npm run test:direct`, and TS checks. Commit.

**Evidence:** 8 intent unit tests passed; the two new browser races failed with
original App restored, then passed with the owner. `CI=true npm run test:browser
-- tests/browser/external-intent.spec.ts tests/browser/review-fixes.spec.ts
tests/browser/phone-commands.spec.ts` passed 17. `npm test` passed 301;
types/lint/format passed. Configured SDK with `CI=true npm run test:direct`
passed 61. Navigation, playback-state and catalog-context snapshots guard intent.

## D. Bound live-stream lifecycle and capacity — P2, R4; after A

**Files:** `src/phone/core/stream.ts`, `src/phone/core/transport.ts`,
`native/CineSphere.Direct/RemoteServer.cs`, `Remote/RemoteSession.cs`;
`tests/phone-stream.test.ts`, `tests/phone-transport.test.ts`, native session cases.

**Proposed policy:** 5-second open deadline, 45-second idle deadline (three native
15-second heartbeat intervals), 1 MiB maximum incomplete frame, 5-second server
write budget. Two concurrent streams per phone and 16 overall leave capacity
for non-stream requests. These are proposed engineering defaults; check maximum
legitimate serialized library/state payloads before committing the frame bound.

- [x] Reconcile any existing CRLF repair. Add chunk-split LF/CRLF cases (including
      CR and LF in separate chunks), oversized frame, missing headers, silent open
      stream, heartbeat reset and no-replay-on-reconnect regressions.
- [x] Implement decoder bounds and watchdogs. Cancel readers and abort underlying
      fetches on stop, epoch replacement, callback failure or protocol termination.
- [x] Add server saturation/slow-write tests: excess streams rejected without
      starving `/tv/status`, commands or media responses; release permits on all exits.
- [x] Keep actual revocation terminal; sleeping/network loss remains retryable.
- [x] Run stream/transport unit tests, `npm run test:native`,
      `npm run test:direct` and TS checks. Commit client and server bounds as separate
      behavior slices if that makes review clearer.

**Evidence:** reused scoped reader/CRLF fixes from `63160f4`/`dc7ef39` with
new tests first; framing/cleanup and two bounds tests RED→GREEN. Native admission
regression RED→GREEN; native suite 1100 HTTP + 37 policies includes 5-second
stalled-write cancellation. Unit suite 301, Direct 61, types/lint/format passed.
The 1 MiB limit applies to UTF-8 frames; native state has bounded fields/phones
and carries no library or diagnostic payload. Two streams/phone, 16 total;
controls retain request capacity. Client cancellation releases reader ownership.

## E. Decode wire responses and recover the phone shell — P2, R5

**Files:** create `src/platform/directSchemas.ts`, `src/phone/core/catalogSchemas.ts`,
`src/phone/PhoneRecovery.tsx`; modify transport consumers, polling/stream,
`src/phone/main.tsx`. Tests: `tests/direct-protocol.test.ts` (new), existing
`tests/phone-{transport,stream,browse}.test.ts`, `tests/direct/phone.spec.ts`.

**Contract:** `decodeDirectStatus(value: unknown): DirectStatus` is shared by
phone polling/SSE and TV status consumers; `decodeDirectCommands` validates command
responses. Catalog endpoint schemas decode their own payloads. Transport returns
`unknown` or accepts an explicit decoder; generic type arguments alone do not
constitute decoding. Define the supported protocol-version policy centrally.

- [x] Add missing/null/wrong-type/non-finite/oversized/unsupported-version cases,
      alongside intentionally supported older optional fields and valid host fixtures.
- [x] Decode before publishing state. A bad frame must leave the previous valid
      state intact and expose a controlled recovery error; it must not clear pairing.
- [x] Add phone ErrorBoundary with visible retry/reload and pairing retention.
      Exercise a forced render failure and confirm controls can be restored.
- [x] Cross-check representative serialized native responses against the TS
      schemas; avoid separate hand-maintained mocks as the only contract evidence.
- [x] Run endpoint unit tests, `npm run test:native`, `npm run test:direct`,
      `npm run build:phone` and TS checks. Commit.

**Evidence:** 311 unit tests and types/lint/format passed; recovery browser regression
RED→GREEN (1 passed); native 1100 HTTP + 37 policies passed. `npm run test:direct`
passed 62 tests including serialized native status/pairing/queued command decoding,
with `npm run build:phone` executed by that command. The first run exposed a
legacy fixture with an omitted poster; it now decodes to null. No TV claim.

## F. Make reminder batch conflicts recoverable — P2, R6

**Files:** `server/reminders/api.ts`, `repository.ts`,
`native/CineSphere.Direct/Host/ShowReminderService.cs`,
`src/features/shows/reminderSync.ts`, `src/features/shows/ShowReminders.tsx`,
`src/data/repositories.ts`;
`tests/show-api.test.ts`, `tests/show-service.test.ts`,
`tests/show-reminder-sync.test.ts`, native `ShowReminderCases.cs`.

**Proposed contract:** add repository `sync(token, follows)` with one validated
batch transaction and per-item outcomes. A strictly older revision is ignored;
an equal revision with different state is an explicit conflict; neither prevents
unrelated valid items from applying. Return effective revision/state for ignored
or conflicting entries together with inbox items. Preserve newer server state;
do not silently bump and overwrite it on retry. Keep existing PUT semantics.

- [x] Add stale item at beginning/middle/end, equal conflicting revisions,
      duplicates, ordinary retries and a storage-error rollback case.
- [x] Expose outcomes through the native proxy. Re-read current local state
      before applying a sync response; never overwrite a newer local mutation.
      Surface persistent conflicts with a retry/reconcile action. A fresh explicit
      desired-state change may advance beyond the last observed server revision;
      merely retrying an old snapshot may not.
- [x] Preserve queued acknowledgements, tombstones and offline local reads.
      Version/document the additive response contract and mixed-version behavior.
- [x] Run `npm test -- tests/show-api.test.ts tests/show-service.test.ts tests/show-reminder-sync.test.ts`,
      `npm run test:native`, TS checks and relevant show-tracking browser tests. Commit.
      Deployment and real service acceptance remain backlog #10.

## G. Renew reminder leases during slow fetches — P2, R6

**Files:** `server/reminders/worker.ts`, `repository.ts`, `main.ts`,
`src/features/shows/schedule.ts`, `tests/show-service.test.ts`,
`tests/show-fetch.test.ts`; update the service runbook.

**Contract:** `renew(owner, now): boolean` reports retained ownership. Worker
fetch port accepts an AbortSignal; the fetch/retry pipeline propagates it.
Retain the five-minute lease, renew every minute during work, and propose a
four-minute per-show budget. A lost lease aborts the run before further fetches
or writes; release cannot remove another owner's lease.

- [x] Fake-clock tests cross five minutes while a fetch is pending, lose ownership
      to another worker, stop during retry delay and fail a large show's budget.
- [x] Add renewal lifecycle with cleanup in finally, signal-aware waits and
      cancellation through both season workers. Stop fetching after ownership loss.
- [x] Run `npm test -- tests/show-service.test.ts tests/show-fetch.test.ts`,
      `npm run check:types` and `npm run lint`. Record skipped/failed semantics in the
      runbook; commit without running a real reminder job.

**Evidence for F/G:** batch stale/conflict/rollback regressions and lease-loss/budget
regressions RED→GREEN; full `npm test` 321 passed; types/lint/format exit 0.
`npm run test:native`: 1101 HTTP + 37 policies, including proxy outcomes;
`CI=true npm run test:browser -- tests/browser/show-tracking.spec.ts`: 7 passed.
Repository sync commits once; queued acknowledgements remain durable. An explicit
server-settings action reconciles conflicts, while explicit local edits advance
past the observed revision. Renewal failure cancels and stops further work; timeout
continues only after ownership is checked. Service runbook documents old-server
behavior, timeout/skip semantics, and deployment still pending under #10.

## H. Stabilize history query ownership — P2, R7

**Files:** create `src/features/shows/historyQueries.ts`; modify `src/App.tsx`,
`src/data/repositories.ts`, `src/data/library.ts`, watched-state mutation callers;
`tests/show-tracking.test.ts`, `tests/library-commands.test.ts`,
`tests/browser/show-tracking.spec.ts`.

**Contract:** one stable `episodeHistoryKey = ["library", "episode-history"]`;
watched-history commits invalidate/update it explicitly. Ordinary playback
seconds/timestamp updates do not create new history query identities. Backfill
is idempotent and separated from steady readonly reads; preserve durable undo.

- [x] Record query count and history reads over 100 progress samples with no
      watched transition; assert bounded query count and no per-sample full-history scan.
- [x] Exercise finish/unwatch/undo/season mutations/provider import; each updates
      the TV and native handover after storage commit, without stale-history flashes.
- [x] Implement stable query and mutation ownership; benchmark representative
      history sizes before considering new object stores or indexes.
- [x] Run relevant unit tests, show-tracking browser tests, `npm run test:direct`
      and TS checks. Commit with operation-count evidence, not a claim about TV speed.

**Evidence:** stable-query regression RED→GREEN: 100 progress samples retain one
query and one history read; watched commit causes the second read. Migration is
once per runtime; the legacy test now simulates restart after preexisting records.
`npm test`: 322 passed; types/lint/format exit 0; show browser 7 and Direct 62 passed.
Steady history reads are readonly. Existing season/undo/provider cases passed;
this is operation-count evidence, not a physical TV timing claim.

## I. Extract cohesive owners without changing behavior — P2, R8

Do this after the relevant correctness slices. No file-size quota is a success
criterion. Each extraction is a separate commit with its own focused checks.

- [x] **App:** extract `src/app/useNativeHandover.ts` from catalog/library/progress
      publication effects, consuming immutable snapshots and native-ready events.
      Keep C's intent owner and navigation store authoritative. Test publication on
      startup/reconnect, current catalog scope and no stale progress overwrite.
- [x] **Player:** extract `src/features/playback/useSubtitleSession.ts` from
      `Player.tsx`, owning saved restore, staging, cancellation and selection. Keep
      media/stream retry ownership in existing hooks; test menu-open cancellation,
      replacement, missing saved track and failure without consuming stale selection.
- [x] **Phone:** move `createController` into `src/phone/core/controller.ts` with
      injected transport/storage/clock/visibility ports. `useRemote.ts` becomes the
      React subscription/lifecycle adapter. Preserve queue, seek and gesture modules;
      exercise disconnect/stop/visibility during pending pair/seek operations.
- [x] **Native:** extract `Host/CapturedStreamSession.cs` for captured manifests,
      subtitle claims, relay registration/release and cover readiness. HostController
      retains navigation generation and NUI scheduling; collaborator operations carry
      the generation/launch identity. Test superseded captures and release on every
      exit. Extract service/catalog route handling from RemoteServer after that.
- [x] **Data:** split `src/data/repositories.ts` into the shared IDB transaction
      adapter and domain repository modules only after H establishes history ownership.
      Preserve `storage` facade and existing transaction atomicity/quotas.
- [x] For each extraction run relevant unit/native/browser tests plus TS checks
      as applicable. After all extractions, run `npm run check` and, on a configured
      SDK machine, `npm run build:direct`. Record physical checks as pending.

**I/App evidence:** types/lint/format passed; 323 unit tests, focused browser 36, Direct 62, native 1101 HTTP + 37 policies passed for the extraction set. Physical validation remains pending.

**I/Player evidence:** types/lint/format passed; 323 unit tests, focused browser 36, Direct 62, native 1101 HTTP + 37 policies passed for the extraction set. Physical validation remains pending.

**I/Phone evidence:** types/lint/format passed; 323 unit tests, focused browser 36, Direct 62, native 1101 HTTP + 37 policies passed for the extraction set. Physical validation remains pending.

**I/Native evidence:** types/lint/format passed; 323 unit tests, focused browser 36, Direct 62, native 1101 HTTP + 37 policies passed for the extraction set. Physical validation remains pending.

**I/Data evidence:** types/lint/format passed; 323 unit tests, focused browser 36, Direct 62, native 1101 HTTP + 37 policies passed for the extraction set. Physical validation remains pending.

## J. Close verification gaps and establish a trustworthy baseline — P2, R9

**Files:** `package.json`, `eslint.config.mjs`, Playwright configs and fixtures,
`.github/workflows/quality.yml`, native project configuration;
`tests/browser/subtitle-preferences.spec.ts`, native device-control tests.

- [x] Diagnose the observed subtitle test with trace/state capture before fixing
      it. Replace immediate dialog `.count()` branching with an awaited terminal state
      only if evidence confirms the race. Run it repeatedly then the full suite;
      do not weaken the subtitle persistence assertions.
- [x] Give browser and Direct suites distinct artifact directories and make local
      server reuse opt-in or verify workspace identity. Exercise parallel artifact
      creation and occupied-port rejection without killing another thread's server.
- [x] Extend formatting coverage to server/deployment/provider JS with explicit
      scripts; introduce general lint rules by maintained source category. Keep
      formatting-only diffs separate from behavior changes. Native C# gets a scoped
      formatter and warning baseline; resolve CS8602 through explicit authorization
      return/non-null flow, not a blanket suppression.
- [x] Inventory embedded provider scripts: retain existing extracted-script
      behavior fixtures and add a parse gate for every generated variant. Do not
      assume linting C# validates JavaScript string contents.
- [x] Inventory expected-failure tests, link each to canonical open work and
      convert them only when the corresponding defect is fixed. Existing Vidy resume
      failures belong to #29, not a new implementation here.
- [x] Run `npm run check`; each touched category must actually be included. Keep
      reminder-container build and Tizen SDK/package validation separately visible
      where CI lacks those environments. Commit check changes with exact evidence.

**J evidence:** subtitle fixture reproduced 1 failure/10 runs; captured DOM had
“Continue watching” while the fixture searched for “Continue watching?”. Awaited
video-or-dialog plus the correct name passed 10/10. `npm run check`: 8 tasks passed,
327 unit, 1101 HTTP + 37 native policy checks, browser 245 (including the two
existing expected-failure cases tracked by #29), Direct 62. Browser/Direct artifacts
were produced concurrently in distinct directories without deletion/collision.
An owned occupied-port probe returned the expected exit 1 and left that server
alive until explicit cleanup. Native warning is fixed; scoped formatter check exits 0.
The embedded provider function inventory parses all four static function templates,
the substituted cover, and provider-input; dynamic actions retain native/browser
behavior tests. Real reminder service deployment remains #10.

## K. Consolidate build/style/documentation ownership — P3, R10

**Files:** `scripts/build-direct.sh`, `scripts/build-tv.sh`, `scripts/release.mjs`,
`tests/release.test.ts`, README, feature CSS, docs/backlog and linked records.

- [x] Extract a shared build-only packaging entry used by both scripts; derive
      package ID/version from the manifest and use one documented SDK-resolution
      policy. Preserve wrapper flags/signing/install behavior and release identity.
- [x] Extend release tests for both entry points, changed manifest version,
      missing SDK, signing failure, and no device commands in build-only mode.
      Run `npm test -- tests/release.test.ts`, `npm run build:direct` and TS checks
      applicable to scripts; do not deploy as part of validation.
- [x] Consolidate CSS one feature at a time, moving rules out of cross-feature
      override files without changing cascade/focus. Use existing focus/layout/modal
      browser tests at both TV scales; capture comparisons before/after where useful.
- [x] Correct current capability documentation; retain historical reviews.
      Move completed backlog evidence into linked records, preserving dates and
      verification. Keep one ordered open-work list and explicit pending TV sign-offs.
- [x] Retain cold-start/engine-first-use measurement under existing physical
      performance work #2; no device measurement or lazy-loading change is claimed.
      Preserve IIFE compatibility until that evidence justifies an alternative.
- [x] Documentation-only commits: review diff and `git diff --check` on changed
      files. CSS changes: formatting and relevant browser tests. Commit each scope.

## Common completion gate

For TypeScript changes run `npm run check:types`, `npm run lint`, and
`npm run check:format`, plus each slice's behavioral tests. Run browser and Direct
suites sequentially until J separates their artifact directories. Use `CI=true`
for browser scripts to reject accidental reuse of another workspace's server.
Use `DOTNET_BIN`/`DIRECT_DOTNET` for the configured SDK rather than assuming a fresh
worktree contains ignored tools. Every completed checkbox gets the commands,
exit codes and commit; failed/blocked checks stay visible. Stage only the slice's
files and review the staged diff before committing. No implementation item is
complete solely because this plan exists.

**K evidence:** changed-manifest packaging test RED with the original Direct
wrapper; shared wrappers GREEN (13 packaging/release tests). `npm run build:direct`
completed with 0 warnings/0 errors and no TV contacted. CSS now belongs to catalog,
search and shared controls; 17 focus/layout/subtitle/show browser tests passed.
Completed backlog evidence moved intact into `docs/completed-work.md`; current
capability and SDK-resolution docs updated. Physical measurements remain #2.

**Extraction rulings:** native capture validation/relay/subtitle data moved into
CapturedStreamSession; navigation, claim trust checks and NUI cover scheduling
remain in HostController because they share its document generation. Catalog
routes moved into CatalogRoutes; existing ShowReminderService/OpenSubtitlesService
already own their service dispatch, so no second wrapper was added. The data split
keeps subtitle/source facade methods small while separating IDB, catalog settings
and durable show/progress transactions. No file-size quota was used.

## Final verification, 2026-11-25

The fresh reviewer reported a stale reminder conflict race and two history
consumers still using progress-dependent keys. It also confirmed the late
phone error and native write deadline issues. The reviewer reached its usage
limit before issuing a whole-branch verdict.

- Reminder reconciliation checks the current local revision within the write
  transaction. The stale-response regression failed before the fix and passed
  afterward. The adoption action also guards against obsolete saved conflicts.
- App, Details and Show Tracking now share the same episode history query. The
  100-sample unit regression and show-tracking browser cases passed.
- Phone pair and disconnect errors from obsolete generations are ignored. Tests
  cover disposal before a successful response and replacement before rejection.
- Native streaming bounds the wait even when writes ignore cancellation, then
  aborts the response on timeout. The native stalled writer ignores cancellation
  for ten seconds, while the check requires completion within eight seconds.

The SDK was .NET 6 from the existing local installation. `npm run check:types`,
`npm run lint`, `npm run check:format` and `git diff --check` exited 0.
`npm test` exited 0 with 329 tests. `npm run build:direct` exited 0 with
1101 native HTTP checks, 37 policy checks, and zero package build warnings or
errors. The package build did not contact a TV.

`CI=true npm run check` exited 0 with all eight tasks successful. It reported
328 unit tests before the additional phone rejection test, 245 browser cases
(including the two expected failures tracked under #29), and 62 Direct tests.
The standalone unit run above includes the additional regression. The package
build reran the native suite after the final stream cleanup edit.
