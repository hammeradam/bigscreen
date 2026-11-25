# App reliability improvements — 2026-11-23

## Local-storage retry recovery — complete

If `indexedDB.open` threw synchronously, its Promise executor converted the
exception into a rejected promise that stayed cached indefinitely. Even after
storage became available, saving settings or library data failed until reload.
Connection failures now clear the cached promise in a common rejection handler,
covering both synchronous exceptions and asynchronous open errors.

The regression uses the real repository and fake-indexeddb: fail one open with
`SecurityError`, restore storage, save a title, and read it back. Before the fix,
`npm test -- tests/storage-recovery.test.ts` exited 1 on the second save; after
the fix it exited 0 (1 test passed).

Verification:

- `npm ci --ignore-scripts` — exit 0; 276 packages installed; existing TypeScript
  peer-version warnings; no dependency files changed.
- `npm test` — exit 0; 52 files, 282 tests passed.
- `npm run check:types` — exit 0.
- `npm run lint` — exit 0, no warnings.
- `npm run check:format` — exit 0.
- `git diff --check` — exit 0.

No TV deployment or physical-device acceptance was performed.

## Catalog response-body interruption — complete

The catalog transport wrapped every body-reading exception as unreadable data.
A deadline reached after response headers therefore appeared as a service/data
failure; caller cancellation also lost its AbortError identity. The decoder's
catch now preserves interruptions when the request signal has been aborted.
The outer handler keeps caller cancellations silent and reports deadlines as
network failures. Invalid JSON retains the existing service classification.

Streamed-response regressions stalled the body until an abort. Before the fix,
`npm test -- tests/catalog-transport.test.ts` exited 1 (2 failed, 1 passed), with
both interruption cases incorrectly classified as service errors. After the
fix it exited 0 (3 passed).

Verification:

- `npm test` — exit 0; 53 files, 285 tests passed.
- `npm run check:types` — exit 0.
- `npm run lint` — exit 0, no warnings.
- `npm run check:format` — exit 0.
- `npm run build` — exit 0; existing bundle-size warning.
- `git diff --check` — exit 0.

## Direct transport body deadline — complete

`directRequest` returned the JSON-reading promise without awaiting it inside its
try/finally. This cleared the deadline and detached caller cancellation before
the body finished. Remote polling could hang after headers arrived. Awaiting
body reading keeps both protections active and routes body deadline failures
through the existing readable timeout error.

`npm test -- tests/direct-transport.test.ts` exited 1 before the fix (2 failed,
7 passed): the streamed-body regressions remained unsettled after timeout and
cancellation. After the initial fix it exited 0 (9 passed).

Verification:

- `npm test` — exit 0; 53 files, 288 tests passed.
- `npm run check:types` — exit 0.
- `npm run lint` — exit 0.
- `npm run check:format` — exit 0.
- `npm run test:direct` — exit 1: web/phone builds passed, but `dotnet` was
  absent from PATH in the new worktree.
- `DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' npm run test:direct`
  — exit 0; web and phone builds passed, 60 Direct/phone browser tests passed
  in 1.5 minutes. Existing bundle-size and terminal-color warnings only.
- `git diff --check` — exit 0.

Independent review also identified swallowed caller cancellation in the non-2xx
body-reading catch. A 503 streamed-body regression reproduced it (exit 1;
1 failed, 9 passed), then passed after preserving aborted errors in that catch.
The final targeted unit run passed all 10 tests, and the full unit/source checks
above were repeated successfully after this addition. The 60-test browser run
covered the initial await fix. The final adjustment also passed:

- `DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' npm run test:direct -- --grep 'older host diagnostic errors|real LAN server pairs'`
  — exit 0; web/phone builds and 2 selected Direct browser tests passed.

## Request deadline compatibility — complete

Reminder requests and provider-progress import depended on static
`AbortSignal.timeout`, unlike the existing AbortController-based transports.
With that API absent, reminders threw before fetching and library import caught
the exception silently, retaining an unknown playback position.

Reminder requests now use a controller and a timer cleared in finally, awaiting
body reading so the deadline still covers the entire response. Provider-progress
import reuses `directRequest` with its existing three-second budget, auth header,
and safe error fallback. No schema or resume algorithm changed.

Regression evidence:

- `npm test -- tests/reminder-request.test.ts` — before fix: exit 1 (2 failed,
  2 passed); after fix: exit 0 (4 passed). Covers absent static API, interrupted
  body reading, and timer cleanup after success/failure.
- `npm run test:browser -- tests/browser/request-compatibility.spec.ts` —
  before fix: exit 1 (stored time remained 0 instead of 125); after fix: exit 0
  (1 passed). Disables the static API, reloads the real app, and checks durable
  import plus the Continue dialog displaying 2:05.

Final verification:

- `npm test` — exit 0; 54 files, 292 tests passed.
- `npm run check:types` — exit 0.
- `npm run lint` — exit 0.
- `npm run check:format` — exit 0.
- `npm run test:browser -- tests/browser/request-compatibility.spec.ts tests/browser/playback-regressions.spec.ts --grep 'without static|observed provider time imports'`
  — exit 0; 3 passed, including existing provider resume and restart flows.
- `git diff --check` — exit 0.

Browser checks used mocked provider/catalog responses; no physical acceptance or
real provider playback is claimed.

## My List media filters — complete

My List previously mixed every saved movie and show in one grid. It now offers
All titles, Movies and TV Shows using the same filter controls as catalog Browse.
Filtering happens locally and leaves saved records intact. The count shows the
matching subset against the total when filtered. An empty category explains that
other titles remain saved and offers Show all titles, returning focus to All.

The existing route ViewMemory now retains the selected type while opening a
saved title's details; Back restores both the category and the focused card.
Selecting a top-level tab starts a fresh filter selection, matching Browse.
No new styles, dependency, storage migration, or network request was needed.

The UI/UX skill's navigation guidance informed Back restoration and active-state
semantics. New buttons retain the app's existing visible focus treatment and
expose their selection with aria-pressed; counts announce changes politely.

Regression evidence:

- `npm run test:browser -- tests/browser/my-list-filters.spec.ts` — before
  implementation: exit 1 (2 failed, missing controls); after: exit 0 (2 passed).
  Covers remote arrow/Enter selection, movie/show contents, subset count, Back
  restoration, empty-category recovery/focus, and durable preservation of titles.

Final verification:

- `npm test` — exit 0; 54 files, 292 tests passed.
- `npm run check:types` — exit 0.
- `npm run lint` — exit 0.
- `npm run check:format` — exit 0.
- `npm run test:browser -- tests/browser/my-list-filters.spec.ts tests/browser/library-commands.spec.ts tests/browser/viewing-flows.spec.ts`
  — exit 0; all 10 selected browser tests passed.
- `git diff --check` — exit 0.

Physical TV acceptance has not been performed. The separate existing issue of
Back focus after unsaving the remembered card is recorded in the open backlog.

## My List focus after unsaving — complete

Route memory retained a saved card's focus ID after that title was removed in
details. Returning to My List therefore invoked the generic first-control
fallback. The route focus resolver now recognizes a missing saved-card target
on My List and selects its retained type filter, or Explore movies when the
entire library is empty. Existing targets still restore normally.

Regression evidence:

- `npm run test:browser -- tests/browser/my-list-filters.spec.ts --grep 'Back after unsaving'`
  — before fix: exit 1, 2 failed because useful controls remained unfocused.
- `npm run test:browser -- tests/browser/my-list-filters.spec.ts` — after fix:
  exit 0, all 4 passed. Includes keyboard activation of the recovered control.

Full verification:

- `DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' npm run check`
  — exit 0; all 8 tasks succeeded in 3m18s. Passed type checking, lint,
  formatting, 292 unit tests, 247 web browser tests, 60 Direct/phone browser
  tests, 1084 native HTTP integration checks, and 37 native policy/bounds checks.
  Web and phone builds passed; existing bundle-size/terminal-color warnings.
- `git diff --check` — exit 0.

Independent code review of the My List feature and focus fallback found no
blocking issues. Physical My List acceptance remains in the open backlog.

## Readable token-verification failures — complete

Successful HTTP authentication responses were read without checking their shape.
Malformed JSON leaked a SyntaxError into setup, null was mistaken for a network
failure, and missing/non-boolean success fields blamed the entered token.
Validation now requires a boolean success field and explains unreadable responses
as a retryable TMDB service problem. Explicit unsuccessful verification, HTTP
credential denial, network errors, and cancellation behavior remain unchanged.

Regression evidence:

- `npm test -- tests/connection.test.ts` — before fix: exit 1 (5 failed,
  4 passed); after fix: exit 0 (9 passed). Tests malformed JSON, null, array,
  missing success, non-boolean success, and explicit unsuccessful verification.
- Browser setup coverage verifies the readable message, retained token, successful
  retry with the same input, and durable saved credentials.

Verification:

- `npm test` — exit 0; 54 files, 298 tests passed.
- `npm run check:types` — exit 0.
- `npm run lint` — exit 0.
- `npm run check:format` — exit 0.
- `npm run test:browser -- tests/browser/onboarding.spec.ts tests/browser/connection-regressions.spec.ts`
  — exit 0; all 9 passed, including existing network/cancellation flows.
- `git diff --check` — exit 0.

## Live phone stream request cleanup — complete

A revoked or sleeping event exits the live reader. The connection attempt then
forgot its AbortController without aborting the owned fetch, allowing a server
that kept its response open to retain an abandoned connection. Each attempt now
aborts its request in finally before releasing controller ownership. Auth errors
still stop retries; sleeping errors retain the existing retry schedule.

Regression evidence:

- `npm test -- tests/phone-stream.test.ts` — before fix: exit 1 (2 failed,
  6 passed), because the owned signal remained active after both terminal events;
  after fix: exit 0 (8 passed). Tests also preserve failure status and retry policy.

Final verification:

- `npm test` — exit 0; 54 files, 300 tests passed.
- `npm run check:types` — exit 0.
- `npm run lint` — exit 0.
- `npm run check:format` — exit 0.
- `npm run build:phone` — exit 0.
- `DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' npm run test:direct -- --grep 'pushes TV changes|paused TV|disconnect clears|older host diagnostic errors'`
  — exit 0; web/phone builds and all 4 selected browser tests passed. Existing
  bundle-size and terminal-color warnings only.
- `git diff --check` — exit 0.

The user requested finishing the current task. CRLF stream framing remains open
in the backlog; it was not implemented. No TV deployment or physical acceptance
was performed.

## Phone event framing with CRLF — complete

The phone now recognizes LF, CRLF, and mixed blank-line delimiters. State
frames are published when the full delimiter arrives. Regression tests cover
a split delimiter, a split UTF-8 character, multiline data, and unfinished
frames. The two new tests failed before the fix and passed after it.

- `npm test` — exit 0, 302 tests passed.
- `npm run check:types`, `npm run lint`, and `npm run check:format` — exit 0.
- The subagent ran the Direct live-state browser test with a temporary
  loopback-only Playwright config and the local .NET SDK. One test passed.
- `git diff --check` and `git diff --cached --check` — exit 0.
