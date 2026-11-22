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
