# Codebase quality review — 2026-11-23

**Reviewed revision:** `e167e51` (`feat/opensubtitles-search`), in dedicated branch
`docs/codebase-review-2026-11-23`. This is the user's current code, not a claim
about `main` or the unmerged work in other task worktrees.

**Assessment:** retain the architecture and improve ownership at its boundaries.
The codebase has strong foundations and substantial regression coverage. New
features have accumulated orchestration in App and the native host, while some
new transport paths bypass the cancellation, validation and bounded-work rules
already used elsewhere. A rewrite or broad folder reshuffle is not warranted.

**Deliverable:** review and proposed remediation only. No production behavior was
changed. [Remediation record](../completed-work.md#codebase-quality-remediation) tracks the
work; [the implementation plan](../superpowers/plans/2026-11-23-code-quality-improvement.md)
provides subordinate steps. Existing resume, playback-overlay, performance and
physical-acceptance items retain their owners. Earlier completed reviews are
historical records, not superseded plans.

## Coverage and limits

Reviewed the structure and critical paths across the TV React app; navigation,
focus and playback ownership; catalog/query/persistence; phone pairing,
commands, polling and event streams; native lifecycle, HTTP routing, sessions,
capture/relay and diagnostics; reminder API/SQLite worker and deployment;
styles, tests, build/release scripts and CI. Read the earlier quality review and
current backlog to avoid reopening completed work.

This is a repository-wide architectural and targeted correctness review, not a
line-by-line proof of every file or a security audit. Generated assets, design
archives, vendor library internals and experiment code are outside production
correctness claims. No TV, real provider account, remote deployment or hosted CI
run was exercised. Desktop browser tests cannot establish NUI thread behavior,
hardware decoding, physical remote timing or provider availability.

## What is working well

- Strict TypeScript and unused-code checks, schema-backed catalog/storage reads,
  quota recovery and transactional durable writes are meaningful foundations.
- Navigation and playback already have explicit state machines and generation
  checks. Fix callers that bypass them instead of introducing another store.
- Native `HostPorts` permit deterministic host tests; relay implementations bound
  payload sizes, reject unsupported manifests and constrain upstream access.
- Phone commands have queue bounds, host revisions and expiry. Saved pairing,
  diagnostics redaction, build identities and explicit device acceptance exist.
- Unit, browser, HTTP integration and release tests exercise real workflows.
  Preserve these tests during extraction; file size alone is not a defect.

## Findings

P1: user-visible recovery or intent can be lost; address before structural work.
P2: concrete edge-case defects or significant maintainability/verification gaps.
P3: consolidation and measured optimization. “Source-confirmed” means the code
path exists; it does not mean a physical-device incident was reproduced.

### R1 · P1 · Host sleep is reported as phone revocation

**Source-confirmed:** `native/CineSphere.Direct/Remote/RemoteSession.cs:550`
returns a null stream snapshot for both inactive host and forgotten token.
`RemoteServer.cs:251` emits `revoked` for every null snapshot.
`src/phone/core/stream.ts:119` converts that event to 401, and
`src/phone/useRemote.ts:232` clears the saved bearer on 401/403. The client already
understands a separate `sleeping` event, but this server path never sends it.

A phone whose open stream observes host suspension loses its local remembered
session even though the host retains it. The ordinary polling path instead
returns 503 and keeps the token. Existing native paused-session tests cover the
polling response, not this end-to-end stream distinction.

**Fix:** represent active/sleeping/revoked explicitly; send sleeping on suspension,
retain the bearer, reconnect after wake, and reserve revocation for invalidated
sessions. Test pause/wake with an already-open stream and a separate forget case.

### R2 · P1 · Direct request deadlines end before successful JSON bodies finish

**Reproduced:** `src/platform/directTransport.ts:69` returns `response.json()`
without awaiting it inside the try/finally. The finally clears the timeout and
removes caller cancellation as soon as headers have arrived. A stalled success
body can therefore hang a sequential TV command/status poll indefinitely.
`src/features/shows/reminderSync.ts:16` has a related unawaited parse, although
its independently created timeout signal remains active; do not mechanically
assume all return sites have the same defect.

The review probe returned successful headers immediately, left JSON pending,
and advanced 100 ms against a 10 ms deadline: the request remained pending and
its signal was not aborted. Existing Direct transport tests only hang `fetch`
before headers, so they miss this phase.

**Fix:** keep the timer and caller signal attached through body consumption.
Test successful headers followed by stalled body, abort during body read,
malformed JSON, normal JSON and 204. Reuse the transport where equivalent raw
fetch callers have duplicated deadline/error handling.

### R3 · P1 · Cast and return preparation can override newer navigation

**Source-confirmed:** `src/App.tsx:201` awaits details and season queries before
calling `navigate` or `controller.requestPlay`. The initial-next effect around
line 380 does the same and can navigate on failure. Neither captures a navigation
or operation generation before the first await. The playback controller protects
its own source read, but that ownership starts only after these catalog awaits.

If the viewer moves to Settings, goes Back, or starts another title while catalog
resolution is pending, an old cast/return can still take over the screen. A
serial phone command queue does not serialize physical remote input or local UI
navigation. The existing source-read cancellation regressions cover a later
stage, not this preparation stage.

**Fix:** create one owned external-playback-intent resolver, checking navigation,
replacement and disposal after each await and before side effects. Stale errors
must not produce notices or navigate either. Preserve explicit consecutive
remote commands and intentional provider return navigation.

### R4 · P2 · Live streams lack liveness, framing and admission bounds

**Reproduced:** `src/phone/core/stream.ts:49` recognizes only LF-LF boundaries.
A complete CRLF-framed state produces zero events. The current native writer
uses LF, so this is a framing robustness gap, not evidence that its normal
output is broken. Another worktree may already contain a framing repair;
reconcile it before implementing this slice.

`createStream` has reconnection timers only after close/error. A stream that
opens and then stays silent has no idle deadline; the probe advanced two minutes
without a failure or scheduled timer. A fetch waiting for headers has the same
missing deadline. The native sender normally pings every 15 seconds, but that
cannot help a client without a watchdog after a dropped network path. The
parser also retains an unbounded incomplete frame and releases its reader lock
without cancelling the body when a callback throws.

**Source-confirmed server risk:** all requests, including long-lived streams,
share 32 slots in `RemoteServer.cs:26,320`. `OpenStream` has no per-phone stream
admission bound, and `WriteEvent` uses only the process shutdown token. Repeated
connections or stalled writes can retain slots needed by control and playback
requests. Saturation was not reproduced in this review.

**Fix:** separate open/idle deadlines, bounded frame parsing, explicit reader
cancellation and server stream admission/write budgets. Preserve command
expiry/no-replay behavior. Test split CRLF boundaries, no headers, no pings,
overlarge frames, revoked/sleeping cleanup and stream saturation.

### R5 · P2 · Phone and Direct response types do not validate the wire contract

**Reproduced boundary gap:** `src/phone/core/transport.ts:19` returns `any`;
`src/phone/core/catalog.ts` casts fields and collections; stream parsing casts
JSON to `DirectStatus`. A probe delivered `{ playback: "invalid" }` directly to
`onState`. TV `directRequest<T>` likewise supplies compile-time types without
runtime validation. This contrasts with the decoded catalog/storage paths.

Malformed/mismatched payloads can mutate connection state before a consumer
throws. The stream callback catch can hide these failures; phone React startup
has no error boundary (`src/phone/main.tsx`). There is no claim that normal native
responses currently contain these malformed values.

**Fix:** schemas at endpoint boundaries, a shared status decoder for polling and
SSE, finite numeric bounds, explicit unsupported-version handling and tolerant
optional fields where compatibility is intentional. Keep `unknown` until decoded.
Add recoverable phone render fallback after fixing the boundary, with reconnect
available; do not silently wipe stored pairing on a decode error.

### R6 · P2 · Reminder synchronization and worker ownership have recovery gaps

**Reproduced:** `/v1/sync` (`server/reminders/api.ts:39`) calls transactional
`repo.follow` independently for each item. With items 10/20/30 and item 20 having
a newer stored revision, the API returns 409 after committing 10 and before
processing 30. A repeated stale item blocks every later item. The caller receives
neither per-item outcomes nor authoritative revisions, and the native proxy
turns upstream failure into a generic error. Partial application alone is not
necessarily wrong; the absence of a recoverable batch/conflict contract is.

**Source-confirmed:** the worker holds a five-minute lease but renews it only
after `fetchSchedule` and `apply` (`worker.ts:18`). Schedule fetches traverse every
season with two workers; each request may retry. There is no total per-show
budget or lease renewal during fetch. A slow large show can outlive the lease,
fail `apply`, and leave subsequent shows fetching under an already-lost lease.
No production long-fetch incident was reproduced.

**Fix:** define transactional, observable per-item batch outcomes and a client retry
path that does not overwrite newer desired state. Renew ownership during long
fetches, abort on lease loss, and bound the per-show operation. Exercise these
with fake clocks/deferred responses. Keep deployment/backup acceptance under
existing backlog #10; do not change the optional service into an app dependency.

### R7 · P2 · Episode-history reads create new queries for every progress revision

**Source-confirmed performance risk:** `src/App.tsx:110` puts a serialization of
all progress keys/timestamps/watched flags into the episode-history query key.
Normal progress updates therefore create a new cache entry. Its query reads all
settings and progress using a readwrite transaction and may backfill history
(`src/data/repositories.ts:263`). The result is then included in native handover
publication effects. This makes frequent progress updates trigger full-history
work and retain multiple equivalent snapshots until query garbage collection.

This is a mechanism finding, not a measured cause of TV stutters. The existing
catalog-navigation measurement does not cover playback progress/history work.

**Fix:** use a stable history key and explicit history invalidation/publication
when watched history actually changes. Separate one-time backfill from steady
reads, preserve commit-before-UI semantics, and test query count/IDB reads across
repeated progress samples. Measure representative large libraries before adding
indexes or changing the database schema.

### R8 · P2 · Orchestration is accumulating in a few ownership hotspots

`src/App.tsx` again owns cast resolution, provider-return recovery, native
catalog/library/progress publication, preferences, route rendering and playback
composition. `Player.tsx` combines media lifecycle, engine selection, subtitles,
subtitle restoration/cancellation, focus and overlays. The phone controller is
embedded in `useRemote.ts` even though command/polling/gesture modules already
provide useful seams.

`HostController.cs` mixes lifecycle/input/generations with three capture message
formats, subtitles, relay registration, covers and handoff. `RemoteServer.cs`
now contains catalog/library merging and service endpoints despite its
transport-only class comment. Dense multi-statement native code and JavaScript
inside C# strings make review and static checking harder. Existing script
behavior tests are valuable and should be retained.

**Fix:** extract by ownership, in small behavior-preserving commits: external
intent + native handover from App; subtitle session from Player; plain phone
controller from its React adapter; native captured-stream session behind the
existing generation owner; route handlers from HTTP transport. Keep one authority
for navigation, launch IDs and cancellation. Do not split classes into partial
files merely to reduce line counts or introduce generic service frameworks.

### R9 · P2 · Green checks do not cover all maintained code or all failure modes

`check:format` omits `server/**/*.ts`, deployment files, native C# and provider
JavaScript. ESLint config has Query and Hooks rules but no general recommended
JavaScript rule set; scripts/provider JS do not receive a meaningful general
rule gate. Native nullable warnings are not fatal. Fresh native tests emitted
CS8602 at `Host/NetworkDeviceControls.cs:93` (the helper establishes a field but
the compiler cannot see its postcondition; this is not proof of a null crash).

Both Playwright configurations default to the same artifact directory. Concurrent
review runs collided during trace teardown (ENOENT); sequential runs are required
until artifact ownership is separated. This is a test-harness limitation exposed
by review orchestration, not a diagnostics feature defect.

Local browser configuration permits reusing an existing server on fixed ports,
which can validate another worktree. This review used `CI=true` so an occupied
port fails instead. The full browser run also failed the external-subtitle
preference test while 241 tests passed; a clean isolated rerun passed. See verification below. Its immediate
`.count()` check for an asynchronously created resume dialog is a concrete
fixture race candidate, not an established root cause until traced. Two known
resume reproductions are expected-failure tests under existing backlog #29.

**Fix:** scoped general lint rules and complete formatting coverage, incremental
native formatting/nullability, isolated test server ownership, deterministic
fixture waits, and explicit tracking for expected failures. Add assertions for
body-stage timeouts, stream pause/wake and stale pre-controller work. Do not
replace behavioral coverage with source-string assertions or silence warnings.

### R10 · P3 · Build, style and documentation ownership needs consolidation

`build-direct.sh` and `build-tv.sh` duplicate asset copy, native build, manifest
and repackaging. They differ in SDK resolution and package/version derivation;
the former hardcodes `org.cinesphere.direct-0.1.0.tpk`. Keep one build-only path
and a separate explicit sign/deploy wrapper with existing release safety tests.

Style files are split but still rely on global import order and cross-feature
rules in `features-refinements.css` and `controls.css`. Consolidate a feature's
rules when changing it, preserving the cascade with focus/modal/player checks.
A wholesale CSS rewrite has no demonstrated value here.

README's limitations still say adaptive streaming and track enumeration are not
implemented despite the current HLS/DASH/audio code. Backlog combines open work
and extensive completed logs and its introductory physical-signoff wording can
be mistaken for approval of newer features. Keep a concise ordered open list and
move completed evidence into linked review records without deleting history.

The web build emits a 1,735.49 kB minified JS bundle (518.51 kB gzip) and a size
warning. This is not a measured startup defect. Measure cold start, parse cost
and playback first-use on the target TV before choosing lazy engine loading;
the current IIFE packaging makes automatic code-splitting a nontrivial change.
Coordinate measurement with backlog #2 rather than proposing a bundler rewrite.

## Recommended approach

First preserve intent and recoverability (R1–R3 plus existing #29/#20), then
harden boundaries and tests (R4–R7/R9), then extract owners (R8), and finally
consolidate build/styles/docs (R10). Each slice must have a regression or a
behavior-preservation check and its own commit. Existing worktrees may already
contain portions of these fixes; integrate verified work rather than duplicating
it. No dependency upgrades, state-library replacement or repository-wide
formatting should be bundled into reliability fixes.

## Verification record

Environment: Node `v26.5.0`, npm `11.17.0`, existing .NET SDK `6.0.428`.

- `npm ci --ignore-scripts --no-audit --no-fund` — exit 0, 276 packages installed;
  peer warnings for TypeScript 7 versus transitive typescript-eslint ranges.
  No dependency/lockfile changes were made. This was not a vulnerability audit.
- `npm run check:types` — exit 0.
- `npm run lint` — exit 0.
- `npm run check:format` — exit 0; all matched files formatted (scope above).
- `npm test` — exit 0; 281 tests across 51 files.
- `npm run test:native` — initial exit 1, `spawnSync dotnet ENOENT` in this fresh
  worktree. Retried with the configured existing SDK:
  `DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' npm run test:native`
  — exit 0; 1084 Direct HTTP integration checks and 37 native policy/bounds checks;
  one CS8602 warning as described above.
- `npm run build` — exit 0; web bundle built, chunk-size warning above.
- `npm run build:phone` — exit 0.
- `npm test -- tests/review-probes.test.ts` — exit 0; five temporary probes
  confirmed the observed faulty/weak behavior described in R2, R4, R5 and R6.
  These are reproductions, not passing correctness tests. Fixture removed after
  the run; exact source retained in the appendix for reproduction.
- `CI=true npm run test:browser` — exit 1; 241 passed, one failure at
  `tests/browser/subtitle-preferences.spec.ts:329` waiting for `video`. Expected
  resume failures remain expected; this is not an all-green browser baseline.
- `CI=true npm run test:browser -- tests/browser/subtitle-preferences.spec.ts --grep 'external subtitle toggles'`
  — first rerun overlapped the Direct suite and exited 1 with trace-file ENOENT;
  a clean sequential rerun exited 0, one test passed. This does not erase the
  original full-suite failure or establish its root cause.
- `DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' CI=true npm run test:direct`
  — first run exited 1: 59 passed, diagnostics trace teardown failed with ENOENT
  while the other runner shared its artifact directory. A clean sequential rerun
  exited 0: all 60 tests passed.
- `npx prettier --check docs/reviews/2026-11-23-codebase-review.md docs/superpowers/plans/2026-11-23-code-quality-improvement.md`
  — exit 0. Relative document links and the ten-finding/eleven-slice mapping were
  checked with a local Python assertion script (exit 0).
- `git diff --check -- docs/backlog.md docs/reviews/2026-11-23-codebase-review.md docs/superpowers/plans/2026-11-23-code-quality-improvement.md`
  and `git diff --cached --check` — exit 0. Reviewed documentation-only diff;
  implementation checkboxes remain open. Local commit is recorded in the handoff.

No `npm run check`, Tizen package build, signing, deployment or device acceptance
is claimed. The focused commands above establish their own scopes only.

## Review completion

- [x] Inspect runtime, organization, tests and prior work; paths/findings above.
- [x] Run baseline checks and focused probes; results above.
- [x] Write proposed remediation and link new work to backlog #30.
- [x] Collect final test results and prepare the reviewed documentation handoff;
      exact commands/results above. The local commit is recorded in the thread.

## Reproduction appendix

Save the following as `tests/review-probes.test.ts`, run
`npm test -- tests/review-probes.test.ts`, then remove only that temporary file.
These assertions intentionally prove current undesirable behavior at `e167e51`;
reverse them into desired-behavior regressions when implementing the fixes.

```ts
import { afterEach, expect, it, vi } from "vitest";
import { directRequest } from "../src/platform/directTransport";
import { readEvents, createStream } from "../src/phone/core/stream";
import { ReminderRepository } from "../server/reminders/repository";
import { handleReminderRequest } from "../server/reminders/api";
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it("observed: successful headers end deadline before JSON body", async () => {
  vi.useFakeTimers();
  let signal: AbortSignal | undefined;
  let finish!: (value: unknown) => void;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url, init) => {
      signal = init.signal;
      return {
        ok: true,
        status: 200,
        json: () =>
          new Promise((r) => {
            finish = r;
          }),
      };
    }),
  );
  let settled = false;
  const result = directRequest("/tv/status", undefined, {
    timeoutMs: 10,
  }).finally(() => {
    settled = true;
  });
  await vi.advanceTimersByTimeAsync(100);
  expect(settled).toBe(false);
  expect(signal?.aborted).toBe(false);
  finish({});
  await result;
});
it("observed: CRLF event frames are dropped", async () => {
  const received: unknown[] = [];
  await readEvents(
    new Response('event: state\r\ndata: {"mode":"app"}\r\n\r\n'),
    (e) => received.push(e),
  );
  expect(received).toEqual([]);
});
it("observed: silent open stream has no liveness deadline", async () => {
  vi.useFakeTimers();
  let body!: ReadableStreamDefaultController<Uint8Array>;
  const failure = vi.fn();
  const client = createStream({
    open: async () =>
      new Response(
        new ReadableStream({
          start(c) {
            body = c;
          },
        }),
      ),
    onState: vi.fn(),
    onFailure: failure,
    onLink: vi.fn(),
    onUnavailable: vi.fn(),
    isActive: () => true,
    isHidden: () => false,
  });
  client.start();
  await vi.advanceTimersByTimeAsync(120000);
  expect(failure).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
  client.stop();
  body.close();
});
it("observed: malformed state reaches consumer", async () => {
  const state = vi.fn();
  const client = createStream({
    open: async () =>
      new Response('event: state\ndata: {"playback":"invalid"}\n\n'),
    onState: state,
    onFailure: vi.fn(),
    onLink: vi.fn(),
    onUnavailable: vi.fn(),
    isActive: () => true,
    isHidden: () => false,
  });
  client.start();
  await vi.waitFor(() =>
    expect(state).toHaveBeenCalledWith({ playback: "invalid" }),
  );
  client.stop();
});
it("observed: stale middle item leaves a partially committed sync", async () => {
  const repo = new ReminderRepository(":memory:");
  try {
    const token = repo.enroll("UTC");
    repo.follow(token, 20, true, true, 2);
    const response = await handleReminderRequest(
      repo,
      new Request("http://localhost/v1/sync", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          follows: [10, 20, 30].map((seriesId) => ({
            seriesId,
            following: true,
            remindersEnabled: true,
            clientRevision: 1,
          })),
        }),
      }),
    );
    expect(response.status).toBe(409);
    expect(repo.seriesIds().sort((a, b) => a - b)).toEqual([10, 20]);
  } finally {
    repo.close();
  }
});
```
