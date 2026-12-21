# Testing strategy

Use the narrowest suite that exercises the changed behavior while working, then
run the relevant static checks and integration suites before committing.
`npm run check` remains the full automated gate; no suite establishes physical
TV or live-provider acceptance.

## Commands and boundaries

| Command | Purpose |
| --- | --- |
| `npm test` | Fast Node unit and integration checks: state transitions, protocol validation, storage, request cancellation, packaging fixtures. |
| `npm test -- tests/phone-transport.test.ts` | A focused unit file; add `-t 'test name'` for one behavior. |
| `npm run test:browser -- tests/browser/library-commands.spec.ts` | Development-server browser behavior with isolated browser storage and mocked catalog/artwork. Does not build production assets. |
| `PLAYWRIGHT_BROWSER_TARGET=bundle npm run test:browser` | Run the bundle-compatible browser specs against an existing web bundle in `dist/`. |
| `npm run test:production` | Build and test the production IIFE under its restrictive CSP, including navigation and persistence after reload. |
| `npm run test:production:run` | Test an existing web bundle in `dist/`, used after the CI build. |
| `npm run test:direct` | Build web/phone bundles and test the real local .NET host and phone UI. Runs serially because tests share host state. |
| `npm run test:native` | Native HTTP, policy and bounds checks, including occupied-port recovery. Requires .NET 6. |
| `npm run test:benchmark` | Explicit catalog measurements at 20, 200 and 1,000 cards, at 1080p and 4K. Writes JSON artifacts; not a correctness gate or a physical-TV performance claim. |
| `npm run check:turbo` | Verify cache invalidation, imported-source coverage, cold/warm execution and output restoration in an isolated snapshot. |
| `npm run check:cached` | Run the cacheable static checks, unit tests and web/phone builds used by CI. |
| `npm run check` | Types, lint, formatting, unit tests, native checks and all three correctness browser suites. |

Use `PLAYWRIGHT_PORT=5299` to run development browser tests in another worktree
without touching an existing server. Production smoke tests use
`PLAYWRIGHT_PREVIEW_PORT` (default 4173). Servers use strict ports and refuse to
reuse an unrelated server unless `PLAYWRIGHT_REUSE_SERVER=1` is explicitly set.
Direct uses `PLAYWRIGHT_DIRECT_PORT` (default 9376) and one worker per host.
Native integration fixtures obtain OS-selected candidate ports and retry bind
collisions, without stopping any existing listener. For overlapping runs
that start the same Vite command, use separate worktrees. To share a server,
start it independently of the test runs, set `PLAYWRIGHT_REUSE_SERVER=1`, and
give each run a distinct `--output` path. Playwright clears its output
directory at startup.

## GitHub Actions

The Quality workflow starts two development browser shards alongside the
cacheable desktop checks and bundle build. Two bundle-backed browser shards,
the production CSP smoke test, and two Direct shards download the shared
web and phone bundles. Each Direct shard starts its own host and runs one
worker. The first Direct shard also runs the native checks. Failures upload
traces per shard.

`playwright.config.ts` lists the specs that run against the web bundle.
`PLAYWRIGHT_BROWSER_TARGET=dev` runs the other specs. With the variable
unset, `npm run test:browser` runs the entire suite against Vite dev.

CI reuses npm downloads, Turbo task results, and Chromium's headless shell
keyed by runner image, architecture and installed Playwright version. Each
browser job installs the required Linux libraries. The workflow runs the
isolated Turbo audit and uploads its evidence. A manual Quality run also
verifies that all six cacheable tasks hit the warm cache.

## What belongs in a test

- Assert an observable contract: a stored record, selected focus, emitted
  command, cancelled request, or user-facing failure. Exercise error and stale
  response paths alongside successful ones.
- Prefer Node tests for framework-free state machines and transport rules.
  Use fake timers for deadlines, retries and cancellation rather than waiting
  real seconds. Keep isolated globals and restore mocks/timers after each test.
- Use browsers for DOM focus, real IndexedDB behavior, media integration and
  built-bundle behavior. Wait for the control or state being exercised before
  issuing commands. Use an explicit response gate when checking loading UI;
  a fixed delay can expire before an assertion on a busy runner.
- Default catalog artwork is synthetic and served locally by the fixture.
  Image loading/error/color tests override that route with their own response.
  Provider and media scenarios must supply their own fixtures; do not make
  correctness depend on public network latency or credentials.
- Retain cross-language protocol and embedded-script checks: their source reads
  protect contracts that TypeScript cannot check. Changes to those native
  inputs must invalidate the unit-test cache.
- Do not use a screenshot merely as evidence that a test ran, or a positive
  timing value as a performance assertion. Failure screenshots and traces are
  automatic; deliberate measurements belong in the benchmark command.
- Avoid deleting a failing test merely to make the gate green. Record genuine
  product failures in [the backlog](backlog.md), with reproduction and a clear
  completion condition. Repair test races without weakening their behavioral
  assertions, and repeat affected tests to check stability.

## Evidence

When changing the harness, compare the same worker count, machine and test
selection. Record elapsed time, pass/fail counts, and whether builds were warm.
Separate removed benchmark work from runtime savings in unchanged tests.
For new high-value failure-path tests, temporarily introduce a representative
fault and verify the test fails, then restore the application code and rerun.
Do not infer coverage improvement from a larger test count alone.

Results from the December 17 testing pass are recorded in
[completed work](completed-work.md). Outstanding layout, phone navigation and
physical-device checks remain in the single [backlog](backlog.md).
