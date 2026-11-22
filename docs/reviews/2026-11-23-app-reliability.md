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
