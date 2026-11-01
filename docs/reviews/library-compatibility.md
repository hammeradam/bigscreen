# Library compatibility baseline — 2026-11-01

Branch: `codex/code-quality-improvements`. Existing uncommitted application changes are preserved.

## Pinned packages

- `@tanstack/react-query`: 5.105.0
- `@tanstack/react-query-persist-client`: 5.105.0
- `@tanstack/react-store`: 0.11.2 (`createStore`, `useSelector` exports verified)
- `zod`: 4.6.7

React remains 18.3.1. Installation reports zero known vulnerabilities. No new runtime polyfills were needed by the tested modern desktop runtime; older-engine requirements remain unverified.

## Evidence

- Before additions: 25 unit tests, 89 browser tests, six Direct browser tests, 354 Direct native checks and 29 legacy native checks passed. Build: 289.50 kB / 90.68 kB gzip.
- After bootstrap: 28 unit tests and 89 browser tests passed. Production build: 318.49 kB / 98.86 kB gzip, a delta of 28.99 kB / 8.18 kB gzip. Store, Zod and persistence are installed but not yet imported by the application; their eventual bundle cost is not included in this delta.
- `node tests/compatibility/library-probe/run.mjs`: builds through the real Vite configuration with `chrome76` and IIFE output; executes Query fetch/cancellation, Store selector update and Zod decoding in Chromium 156.0.8078.4. No uncaught page errors. The temporary probe build goes to ignored `artifacts/library-probe-dist` and never becomes application UI.
- `npm run build:direct`: native SDK compilation and development TPK packaging passed; no TV contacted. This includes the Direct-native checks.

## Pending release acceptance

Task 0 is **not complete** until the packaged behavior is checked on the Direct TV and a Chrome 76-compatible WGT runtime. Transpilation and a modern desktop pass do not establish runtime API compatibility. Do not infer physical remote or NUI behavior from these results. No TV installation was performed.

The QueryClient provider is bootstrapped once per application lifecycle. Tests create independent clients. Feature stores will be introduced alongside their first real workflow in Task 3, rather than adding an unused empty global store. Existing catalog, navigation and playback flows have not yet been migrated.
