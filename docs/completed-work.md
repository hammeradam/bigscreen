# Completed work archive

Moved from [the backlog](backlog.md) on 2026-11-25. Dates and verification below
are historical evidence; physical acceptance remains in the open backlog.

## Cached Quality dependencies and release packaging — 2026-12-25

- [x] Added cache-aware `install-quality-deps` and `restore-quality-deps`
  composite actions keyed by runner OS, Node version and `package-lock.json`.
  The `bundles` job installs dependencies once and saves `node_modules`; the
  desktop, browser and integration jobs restore it and only run `npm ci` on a
  cache miss.
- [x] Split bundle creation into the `bundles` job. It restores the Turbo task
  cache read-only, builds and uploads the web and phone artifacts, and when
  called with `package-release: true` installs .NET/Tizen tools, builds the
  Direct TPK, verifies the embedded manifest, and uploads checksummed
  `release-bundles`. Desktop, browser and integration jobs run after `bundles`
  in parallel.
- [x] Release now calls Quality with `package-release: true`; the separate
  `build` job was removed. `publish` downloads `release-bundles`, re-verifies
  the manifest and checksums, attests the assets with
  `actions/attest-build-provenance@v4`, and creates the GitHub release.
- [x] `actionlint .github/workflows/quality.yml .github/workflows/release.yml`:
  exit 0.
- [x] Prettier checks on the changed workflows and composite actions: exit 0.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`: exit 0.
- [x] `npm test`: exit 0, 381 tests in 64 files.
- [x] Hosted Quality run
  [51693156787](https://github.com/hammeradam/bigscreen/actions/runs/51693156787)
  on `553c6f6` passed all 9 checks in 3m21s, down from 3m34s in
  [run 51690852742](https://github.com/hammeradam/bigscreen/actions/runs/51690852742).
  On this first cache-saving run, `bundles` finished in 37s and saved the
  `node_modules` cache; desktop, browser and integration jobs restored it in
  9-14s instead of the previous 28-43s `npm ci`. Parallel post-bundle
  execution also cut integration bundle-1 from 3m11s to 2m47s from run start.
- Warm same-commit cache verification and Release packaging/attestation
  verification remain pending; tracked in
  [backlog items 32](backlog.md#32-hosted-quality-timing-shard-coverage-and-cache-reuse)
  and [54](backlog.md).

## Reusable Quality release gate — 2026-12-25

- [x] Extracted Quality into a reusable workflow with `workflow_call` and made
  Release call the full Quality suite for the tagged commit before building.
  Release validates the version first, reuses shared Node/npm and .NET/Tizen
  setup actions, verifies the embedded build manifest against the release
  commit, records and checks SHA-256 sums for the release assets, and attests
  published files with build provenance. Workflows use consistent Action
  majors, and Direct jobs reuse the shared .NET/Tizen-tooling action.
- [x] Added `scripts/release.mjs verify-release-manifest` with unit and CLI
  coverage for commit, dirty-tree, schema, digest and derived build-ID checks.
- [x] `actionlint .github/workflows/quality.yml .github/workflows/release.yml`:
  exit 0.
- [x] Prettier checks on the changed workflows, actions, scripts and tests:
  exit 0.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`: exit 0.
- [x] `npm test`: exit 0, 381 tests in 64 files.
- [x] `git diff --check` and `git diff --cached --check`: exit 0.
- Hosted reusable-workflow runs, tag publication and attestation verification
  remain pending; tracked in
  [backlog item 54](backlog.md).

## Dependabot and Chromium artwork transitions — 2026-12-21

- [x] Refreshed the checkout, setup-node, and React Store updates on top of
  the playback reliability fix. `actionlint .github/workflows/quality.yml`
  and `git diff --cached origin/main --check` passed on both workflow updates.
  On the React Store update, `npm ci`, `npm run check:types`, and `npm test`
  passed with 379 unit tests.
- [x] Reproduced the six shared artwork failures from
  [the grouped dependency run](https://github.com/hammeradam/bigscreen/actions/runs/50883715495).
  After `npm run build`, running
  `CI=true PLAYWRIGHT_BROWSER_TARGET=bundle npm run test:browser -- tests/browser/shared-page-transition.spec.ts`
  passed 11 tests on the previous Chromium and failed six on Chromium 161.
  The new browser requested the destination backdrop again after navigation.
  The fade now starts immediately and gives the backdrop up to 50 ms to load
  before deciding whether to animate it. Failed or late images use the fade.
- [x] `npm run build`, `npm run lint`, `npm run check:format`, and `npm test`
  passed with the grouped update and the transition fix. The unit suite had
  379 passes. The command
  `CI=true PLAYWRIGHT_BROWSER_TARGET=bundle npm run test:browser -- --fully-parallel --workers=4 --repeat-each=4 tests/browser/shared-page-transition.spec.ts`
  passed all 44 cases, including image failures and geometry at both resolutions.
  `CI=true PLAYWRIGHT_BROWSER_TARGET=bundle npm run test:browser -- --fully-parallel --workers=2 --shard=2/2`
  passed all 91 cases from the failing CI shard. `git diff --cached --check`
  passed.

## Bundle-backed browser shards — 2026-12-21

- [x] Reused the shared web bundle for 181 browser cases across two shards.
  The two development shards cover the other 185 cases. Playwright
  `--list` output matched the full 366-case suite exactly, with no gaps or
  duplicate cases. The production CSP smoke test has its own job.
- [x] The blocked Vidy seek test waits for the dropped seek before advancing
  Playwright's clock. `npm run test:browser -- tests/browser/vidy-resume.spec.ts --grep blocked-seek --workers=1 --repeat-each=3`
  exited 0 with three passes in 2.3–2.7 seconds per case.
- [x] With `CI=true`, ran
  `npm run test:browser -- --fully-parallel --workers=2 --shard=n/2`
  for both values of `n` under `PLAYWRIGHT_BROWSER_TARGET=dev` and again
  under `PLAYWRIGHT_BROWSER_TARGET=bundle`. The development shards passed
  93 and 92 cases in 64.2 and 68.2 seconds. The bundle shards passed
  91 and 90 cases in 54.9 and 42.7 seconds. Used distinct ports and output
  paths. When Vite rejected a second server of the same type in this
  worktree, the remaining shard ran after the first server exited.
- [x] `npm run test:production:run` passed on its own server after an
  initial attempt shared a preview server that shut down mid-test.
  `npm run test:native` passed 1,147 HTTP and 37 policy/bounds checks.
  `npm ci`, `CI=true npm run check:cached -- --summarize`, both modes of
  `CI=true npm run check:turbo`, `actionlint .github/workflows/quality.yml`,
  and `git diff --cached --check` exited 0.
- [x] [Quality on PR #14](https://github.com/hammeradam/bigscreen/actions/runs/50881636167)
  passed all eight jobs at `fb2f8b9`, including both bundle shards, both
  development shards, the production CSP smoke test, and both Direct shards.
  Workflow wall time fell from 6m 05s to 3m 40s, a 2m 25s reduction (39.7%).
  Summed job durations went from 18m 08s to 17m 52s. The slower development
  shard still finished last. Its test step ran for 2m 48s, compared with
  5m 02s for the slower development shard in the
  [previous passing run](https://github.com/hammeradam/bigscreen/actions/runs/50877581337).
- [x] `gh run view 50877581337 --json startedAt,updatedAt,conclusion,jobs,url`
  and `gh run view 50881636167 --json startedAt,updatedAt,conclusion,jobs,url`
  exited 0. The comparison uses workflow start-to-completion times and the
  sum of job start-to-completion times. These runs used the same Linux runner
  class on different commits. The later commit includes dependency and
  Actions updates from `main`.

## Local CI runtime profile — 2026-12-21

- [x] Timed both development shards, both Direct shards, production, native,
  and cold and warm cache runs. All 366 development cases, 62 Direct cases, one
  production case, 1,184 native checks, and 379 unit tests passed.
- [x] Traced four development cases and measured two scratch experiments.
  The blocked-seek clock prototype passed all three repeats. The matched
  bundle and dev runs passed 36 cases each in both rounds. Exact commands,
  measurements and limits are in the [runtime profile](reviews/2026-12-21-ci-test-runtime.md).
- [x] Reviewed the report and backlog diff. `git diff --cached --check` exited
  0 for the documentation changes.

## Quality workflow test performance — 2026-12-21

- [x] Measured the [previous hosted Quality run](https://github.com/hammeradam/bigscreen/actions/runs/50874584224).
  Chromium setup took 30 seconds. The development browser suite ran for
  8.1 minutes with two workers and recorded 365 passes and one stream-expiry
  failure. Production and Direct browser tests were skipped after that failure.
  The stream-expiry reproduction is recorded in backlog item 53.
- [x] Split development and Direct browser tests into two shards each. The
  desktop job builds and uploads the bundles once and saves Turbo results before
  the browser results are available. Browser jobs cache Chromium's headless shell.
  Playwright's clock replaces wall-clock polling delays in the Direct diagnostics
  test. It took 12.0 seconds in the original local run and 1.7–1.8 seconds across
  three focused repetitions after the change. The original suite run lost an
  output file when a concurrent run reused its output directory. Shard
  verification used separate output paths and ports.
- [x] `npm ci` exited 0 with existing dependency warnings and eight audit
  findings. `CI=true npm run check:cached -- --summarize` exited 0 with six
  successful tasks and 379 unit tests. `CI=true npm run check:turbo` exited 0
  with 26 checks. `CI=true npm run check:turbo -- --warm` exited 0 with six
  cache hits.
- [x] With `CI=true`, ran both values of `n` in
  `npm run test:browser -- --fully-parallel --workers=2 --shard=n/2 --output=test-results/browser-shard-n`
  on ports 15173 and 25173. Both exited 0 with 183 passes each in 2.5 and
  2.6 minutes locally. Ran
  `npm run test:direct:run -- --fully-parallel --shard=n/2 --output=test-results/direct-shard-n`
  with the .NET 6 SDK and ports 19376 and 29376. Both exited 0 with 31 passes
  each in 45.3 and 53.0 seconds. A comparison of both commands' `--list`
  output against their unsharded lists found complete coverage and no overlap.
- [x] `CI=true npm run test:production:run` and
  `CI=true PLAYWRIGHT_PREVIEW_PORT=14173 npm run test:production -- --grep 'production IIFE'`
  each exited 0 with one pass. Production also passed using a browser cache
  containing only Chromium's headless shell and FFmpeg.
  `CI=true npm run test:native` with the local .NET 6 SDK exited 0 with 1,147
  Direct HTTP checks and 37 policy/bounds checks.
- [x] `actionlint .github/workflows/quality.yml`, `npm run check:format`, and
  `git diff --check` exited 0. Hosted timings and cache reuse remain open in
  [backlog item 32](backlog.md#32-hosted-quality-timing-shard-coverage-and-cache-reuse).
- [x] Resolved the PR's conflict with `main` by carrying `actions/setup-dotnet@v6`
  into the Direct jobs and merging the updated lockfile. `npm ci`,
  `CI=true npm run check:cached -- --summarize`, and
  `actionlint .github/workflows/quality.yml` exited 0. All six tasks and
  all 379 unit tests passed after the merge.
## Playback browser reliability — 2026-12-21

- [x] Kept a stream-expiry recovery to one provider launch. A late progress
  save from the unmounting native player changed the resume position, and
  `DirectCursorPlayer` treated that new `startAt`/URL as a reason to cancel and
  relaunch the provider. Launches now latch the attempt URL, start position,
  and `onStart` until a new attempt or playback session begins.
- [x] Closed the `audio-tracks.spec.ts` retry race under load: the test moved
  the video toward 4.5s while the retry's resume seek to about 3.4s was still
  unconfirmed, so the resume confirmation re-applied the earlier target. The
  test now waits for the resume seek to settle before seeking elsewhere.
- [x] Added a `delayed` stream-expiry scenario that slows IndexedDB read-write
  completion. It failed on the old player with three provider launches and
  passes with the fix. `npx playwright test tests/browser/audio-tracks.spec.ts -g "hls exposes" --repeat-each=60 --workers=6`
  passed 60/60 with the test fix; before the fix the same run failed in
  repeat 37 with `startAt=3` instead of `startAt=4`.

## README and agent guidance integration — 2026-12-21

- [x] Integrated both documentation branches and preserved their verification
  records when resolving the shared archive conflict.
- [x] Reviewed the combined diff against `main`.
  `git diff --cached --check main -- AGENTS.md README.md docs/completed-work.md docs/screenshots/cinesphere-home.png`
  exited 0.

## T3 Code worktree guidance — 2026-12-21

- [x] Documented native worktree handoff and the shell fallback in
  [AGENTS.md](../AGENTS.md). `t3_worktree_status` confirmed this thread was
  attached to `docs/t3-worktree-guidance` after handoff.
- [x] Reviewed the documentation diff. `git diff --check -- AGENTS.md docs/completed-work.md`
  and `git diff --cached --check` exited 0.

## README refresh — 2026-12-21

Rewrote the [README](../README.md) around browser setup, Samsung TV installation,
phone pairing, and development checks. Captured the running Home view at 1080p
with sample catalog metadata, TMDB artwork, and seeded Continue Watching entries.

- [x] `npm ci` exited 0 with dependency warnings and eight audit findings
  tracked in backlog item 34. `npm test` passed all 379 tests in 64 files.
- [x] `PLAYWRIGHT_PORT=5413 npm run test:browser -- tests/browser/readme-capture.spec.ts`
  captured the screenshot with a temporary Playwright spec. The first run
  found a partly cropped card. The second run passed after adjusting the
  scroll position to show the full shelf.
- [x] `PLAYWRIGHT_PORT=5413 npm run test:browser -- tests/browser/onboarding.spec.ts`
  passed all five onboarding checks.
- [x] `npm run build:tv -- --help` exited 0 and confirmed the documented
  arguments. No TV was contacted.
- [x] A local link check verified all 24 README links and anchors that point
  into the checkout. `sips -g pixelWidth -g pixelHeight docs/screenshots/cinesphere-home.png`
  reported 1920 × 1080. The screenshot and README diff were reviewed, and
  `git diff --check -- README.md docs/completed-work.md docs/screenshots/cinesphere-home.png`
  exited 0.

## Repository cleanup — 2026-12-21

Removed the unimported external-player stylesheet, unused shell styles and
native methods, and unused TypeScript declarations. Made 28 file-local
TypeScript declarations private to their modules. The playback regression now
checks for an embedded player directly. ESLint skips nested task worktrees.

Removed three duplicate design ZIPs totaling 35.2 MB and the unused web copy of
the launcher icon. All 28 ZIP file entries match tracked originals byte for
byte. The native package uses its own launcher icon and web builds use the
three favicon assets.

Verification:

- [x] `npm ci` exited 0 with the existing peer warnings and eight audit findings
  tracked in backlog item 34.
- [x] `PLAYWRIGHT_PORT=5400 PLAYWRIGHT_PREVIEW_PORT=4400 DOTNET_BIN="$PWD/../../.local/dotnet6/dotnet" npm run check -- --summarize`
  exited 0 with eight successful tasks. Passed 379 unit tests, 1,147 native
  HTTP checks, 37 native policy/bounds checks, 365 browser tests, one production
  smoke test, and 62 Direct browser tests.
- [x] `DIRECT_DOTNET="$PWD/../../.local/dotnet6/dotnet" npm run build:direct`
  exited 0 and produced the development Tizen package. Both native builds
  reported zero warnings and errors.
- [x] `unzip -Z1 artifacts/CineSphere-Direct-0.1.0-dev.tpk` listed the native
  launcher icon, all three web favicons, and the build manifest.
- [x] `npm run check:turbo` exited 0 with 25 cache checks passed.
- [x] `npm run check:turbo -- --warm` exited 0 with all six cacheable tasks warm.
- [x] ESLint's `isPathIgnored` returned true for
  `.worktrees/example/src/App.tsx` and false for `src/App.tsx`.
- [x] `git diff --check` and `git diff --cached --check` exited 0.

## Public GitHub repository and automation — 2026-12-21

Created [hammeradam/bigscreen](https://github.com/hammeradam/bigscreen) as a
public repository with `main` as its default branch and configured `origin`.
Enabled Dependabot vulnerability alerts and automatic security fixes; repository
Actions permissions default to read-only without permission to approve PRs.
Quality runs on main pushes, PRs and manual requests, with a 30-minute timeout,
per-ref cancellation, pinned project Node/npm versions, and 14-day bundle/cache/
failure artifacts. Weekly Dependabot updates cover npm and GitHub Actions.
Ignored per-thread worktrees. No TV deployment or device acceptance was performed.

A clean checkout exposed a pre-existing CI warm-audit failure: native compilation
adds generated C# sources to the unit-test hash. Excluded native `obj`/`bin`
outputs and added a regression probe for both directories. The probe failed
before the fix with `Generated.cs must preserve test`; it passes after the fix.
Hosted cache save/restore across two runs remains backlog item 32.

Verification:

- [x] `npm ci`: exit 0 with existing peer warnings and audit findings.
  `npm audit --json` exited 1 with eight findings (one moderate, five high,
  two critical), tracked in existing backlog item 34.
- [x] `actionlint .github/workflows/quality.yml`: exit 0.
- [x] `npx prettier --check .github/workflows/quality.yml .github/dependabot.yml`:
  exit 0.
- [x] `PLAYWRIGHT_PORT=5399 PLAYWRIGHT_PREVIEW_PORT=4399 DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' npm run check -- --summarize`:
  exit 0, eight successful tasks, 379 unit tests, 1,147 native HTTP checks,
  37 native policy/bounds checks, 365 browser tests, one production smoke test
  and 62 Direct tests. The subsequent warm audit initially failed because of
  generated native sources, prompting the cache-input fix above.
- [x] After the fix, `npm run check:turbo`: exit 0, 24 checks passed.
- [x] After the fix, `npx turbo run check:types lint check:format test build:web bundle:phone --summarize`:
  exit 0, six successful tasks and 379 unit tests passed.
- [x] `npm run check:turbo -- --warm`: exit 0, all six cacheable tasks hit.
- [x] `git diff --check` and `git diff --cached --check`: exit 0 after final
  review before commit.

## Testing branch main integration — 2026-12-17

A concurrent main update `945ee6d` (noninteractive header logo) arrived after
full verification. It merged cleanly. Follow-up verification:

- [x] `PLAYWRIGHT_PORT=5299 npm run test:browser -- tests/browser/ui-refinement.spec.ts tests/browser/page-transition.spec.ts tests/browser/shared-page-transition.spec.ts --workers=4`
  exited 0: all 35 passed in 16.3s.
- [x] `npm run check:types && npm run lint && npm run check:format && git diff --check`
  exited 0. `git diff --cached --check` exited 0 before committing.


Integrated testing work through `11276ff` with main at `4f147be`, preserving
both additions to this archive. Application changes merged without conflicts.
The task worktree and merged local branch are scheduled for removal after
main fast-forwards to this integration commit and clean status/ancestry checks.

- [x] `PLAYWRIGHT_PORT=5299 PLAYWRIGHT_PREVIEW_PORT=4299 DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' npm run check -- --summarize`
  exited 0: eight successful tasks in 4m33.419s. Types, lint, formatting,
  379 unit tests, 1,147 native HTTP checks, 37 policy/bounds checks,
  365 browser tests, one production smoke check and 62 Direct checks passed.
- [x] `git diff --check` and `git diff --cached --check` exited 0 after reviewing
  the combined changes. No physical TV or provider acceptance is claimed.

## Details first-screen layout repair — 2026-12-17

- [x] Reproduced the enabled browser regression before editing: the first
  episode ended at 1154.734375px in a 1080px viewport. Layout instrumentation
  showed a 180px title reservation on a page without backdrop artwork.
- [x] Reduced the no-backdrop title reservation and logo height together to
  3.75rem. This frees 90px at 1080p while keeping the title box stable when a
  logo loads. Long text can still expand naturally. Backdrop pages retain
  their existing title geometry.
- [x] Extended the first-screen regression to 1080p and 4K. The existing logo
  loading test continues to verify stable metadata position.
- [x] `PLAYWRIGHT_PORT=5299 npm run test:browser -- tests/browser/ui-refinement.spec.ts tests/browser/title-logo.spec.ts tests/browser/details-layout.spec.ts --workers=4`
  exited 0: all 23 targeted checks passed in 15.0s (before the additional 4K
  case was added). The original assertion failed in the pre-fix probe.

- [x] `PLAYWRIGHT_PORT=5299 PLAYWRIGHT_PREVIEW_PORT=4299 DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' npm run check -- --summarize`
  exited 0: all eight tasks successful in 4m36.719s. Type checking, lint,
  formatting, 379 unit tests, 1,147 native HTTP checks, 37 policy/bounds checks,
  361 browser tests, one production smoke check and 62 Direct checks passed.
  Both first-screen resolutions passed. Web and phone bundles built/restored
  successfully.
- [x] `git diff --check` and `git diff --cached --check` exited 0 after final
  review.

The loaded Details layout follow-up is closed. Physical TV acceptance remains
open. The earlier red-pipeline testing record below is historical; this run
supersedes its failure status.

## Testing strategy, runtime and reliability — 2026-12-17

- [x] Split development browser checks from production smoke checks. A focused
  `test:browser` run now starts only Vite; `test:production` builds and verifies
  the IIFE under the TV CSP, including saved-title persistence after reload.
  `check:browsers` includes both suites and Direct. Configs forbid `.only` in
  CI; development/preview ports are configurable and strict.
- [x] Moved the two catalog measurement cases to explicit `test:benchmark`.
  Removed the vacuous positive-duration assertion and the unconditional Home
  screenshot/one-second wait. The benchmark still measures 20/200/1,000 cards
  at 1080p and 4K. Its cardinality checks now run with that optional command.
- [x] Default catalog artwork is a local synthetic response. Tests for image
  colors, loading and failures retain their explicit route overrides. Loading
  the title logo now waits on an explicit response gate. Provider timeout tests
  advance browser clocks; playback idle clocks are installed before timers are
  created. The seek preview allows one animation-frame rounding difference,
  while the committed seek target remains exact.
- [x] Added 14 transport cases covering authenticated GET/POST, empty responses,
  five-second header/body deadlines, caller cancellation, timer/listener cleanup,
  malformed JSON, event-stream authentication/fallback/body cancellation and
  session errors. Three temporary faults (late deadline, leaked timer, leaked
  fallback body) each made the relevant new tests fail. Application code was
  restored, and all 379 unit tests pass.
- [x] Embedded native JavaScript now invalidates the unit-test Turbo cache.
  `check:turbo` includes a regression probe for `provider-input.js` and passes
  all 24 checks, including byte-identical output restoration.
- [x] Closed former backlog item 54: duplicate Save waits for the Details Save
  control before dispatching both commands. The transaction and reload
  assertions remain intact. Ten repetitions passed, along with ten repetitions
  each of the logo gate and both provider-deadline tests (40 total).
- [x] Closed former backlog item 33: all four native integration server setup
  paths use OS-selected candidate ports with bounded bind retries. Regression
  checks deliberately occupy a TCP socket and HTTP prefix, prove the existing
  listeners remain intact, verify the replacement serves HTTP, and exhaust the
  retry limit. Two consecutive final native runs pass 1,147 HTTP integration
  checks and 37 policy/bounds checks each. The original November failure was
  `HttpListenerException (48)` in `DirectFixture` during `ProtocolCases.CastCommand`;
  its exact conflicting port was not recorded. No unrelated listener was stopped.

The strategy and focused commands are documented in [testing.md](testing.md).
The scoped testing pass is complete; the remaining layout and intermittent
playback investigations stay open in the backlog. No production application
code or dependencies changed. Physical TV and live
provider acceptance remain open.

Verification commands (exit 0 unless stated):

- `npm run check:types && npm run lint && npm run check:format && npm test`
  — all static checks passed; 379 tests in 64 unit files passed.
- `npm run check:turbo` — 24 cache checks passed.
- `npm run check:turbo -- --warm` — all six cacheable tasks were cache hits.
- `PLAYWRIGHT_PORT=5299 npm run test:browser -- tests/browser/library-commands.spec.ts tests/browser/title-logo.spec.ts tests/browser/vidy-capture.spec.ts tests/browser/stream-capture-script.spec.ts --workers=4`
  — 25 passed in 9.0s.
- `PLAYWRIGHT_PORT=5299 npm run test:browser -- tests/browser/library-commands.spec.ts tests/browser/title-logo.spec.ts tests/browser/vidy-capture.spec.ts tests/browser/stream-capture-script.spec.ts --grep 'duplicate Save|title box|new loading video|hanging subtitle' --repeat-each=10 --workers=4 --fully-parallel --output=test-results/reliability`
  — 40 passed in 19.6s.
- `PLAYWRIGHT_PORT=5399 npm run test:browser -- tests/browser/cleaner-viewing.spec.ts --output=test-results/cleaner-targeted --workers=1`
  — 15 passed in 25.3s.
- `PLAYWRIGHT_PORT=5299 PLAYWRIGHT_JSON_OUTPUT_NAME=.local/browser-final.json npm run test:browser -- --workers=4 --reporter=list,json`
  — exit 1: 359 passed, one pre-existing Details layout failure, 159.65s.
- `PLAYWRIGHT_PREVIEW_PORT=4299 npm run test:production` — one passed in the
  final run (1.8s), including production navigation and persistence.
- `PLAYWRIGHT_PORT=5299 npm run test:benchmark` — two passed in 29.9s;
  both catalog measurement JSON files generated.
- `DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' npm run test:native`
  — two consecutive final runs passed 1,147 HTTP and 37 policy/bounds checks.
- `DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' npm run test:direct`
  — 62 passed after the final fixture update (1.5m).

- `PLAYWRIGHT_PORT=5299 PLAYWRIGHT_PREVIEW_PORT=4299 DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' npm run check -- --summarize`
  — exit 1: seven of eight tasks passed. Types, lint, formatting, 379 unit
  tests, both bundles and native checks passed. Browser checks had 359 passes
  and only the known Details layout failure, using the default six workers.
  The chained production/Direct stages therefore did not execute in this
  command; they were run separately.

- `git diff --check` — exit 0 after reviewing the final source and documentation
  diff. Backlog numbering was checked to be contiguous.
- `git diff --cached --check` — exit 0 after reviewing the staged changes.

The initial four-worker browser baseline used
`npm run test:browser -- --config .local/playwright.baseline.config.ts`
(the ignored config moved the occupied dev port to 5299 and wrote JSON).
It exited 1: 360 passed, three failed, 214.64s. The final development run took
159.65s, but this is not a controlled percentage speedup: it excludes the two
benchmarks and production smoke test, and the baseline included a 30-second
Start Over click timeout. The unchanged provider deadline scenarios decreased
from 13.04s/13.02s to 100ms/94ms in the focused run. Unit execution was already
fast (365 tests initially), so worker isolation was retained.

The remaining browser failure is
`ui-refinement.spec.ts` → “series without backdrop artwork puts episodes within
the first screen”, already tracked under the visual overhaul in the backlog.
Its first episode extends below the 1080px viewport. It remains enabled and
failing; no layout assertion was removed to turn the gate green. The baseline
also had intermittent DASH provider-switch timestamp and Start Over click
failures; both passed in the clean final four-worker run. The intermittent playback checks are recorded in the backlog for a repeated
under-load investigation; two passing final runs do not establish that they
are fixed. The separate phone Back/Down follow-up remains open despite passing
this run.

An intermediate browser run overlapped another run's output directory, causing
missing trace files. That run was discarded as verification evidence and
replaced by the clean standalone run above. Native collision checks initially
exposed HttpListener's separate duplicate-prefix error (400), which the final
helper handles alongside OS address-in-use errors.
## Developer controls main integration — 2026-12-17

Integrated developer-menu work through `4f651a6` with main at `1405730`.
The only conflict was simultaneous archive additions; both records were retained.
Application code merged without conflicts. The merged task worktree and local
branch are scheduled for removal immediately after main fast-forwards to this
integration commit, with clean status and merged ancestry checked first.

- [x] `npm run check:types && npm run lint && npm run check:format && npm test && npm run build`
  exited 0; all 365 tests in 64 files passed. Build retained the existing
  large-chunk warning.
- [x] `npm run test:browser -- --config .local/playwright.developer.config.ts tests/browser/developer-menu.spec.ts tests/browser/artwork-color.spec.ts tests/browser/page-transition.spec.ts tests/browser/shared-page-transition.spec.ts tests/browser/vidy-resume.spec.ts`
  exited 0; all 40 passed (58.5s). Covers the developer popover and controls,
  artwork tint, transitions and playback resume with main's fixes included.
  Ignored local configuration used ports 5273/4273.
- [x] `git diff --check` and `git diff --cached --check` exited 0.

No push, TV deployment or physical acceptance claimed.

## Expanded developer controls — 2026-12-17

- [x] Added an expandable More controls section with persistent Focus targets
  and Layout bounds switches. Green outlines show remote targets, gold marks
  current focus and purple outlines show page/section boundaries. Overlays only
  apply while developer tools are enabled.
- [x] Added a persistent Page transitions switch independent of Reduce motion.
  Turning it off bypasses Home/Details animation and finishes existing motion;
  Reduce motion still takes precedence.
- [x] Added Refresh catalog to invalidate catalog queries and refetch active
  ones, with busy/success/failure feedback. Kept saved titles and history intact.
- [x] Added Reset appearance for tint, motion, text size, transitions and debug
  overlays, preserving connection, playback and developer-button enablement.
- [x] Added Copy diagnostics using a freshly sampled, bounded summary; clipboard
  failure leaves the visible diagnostic data available with an explanatory status.
  No tokens, stream URLs, query keys or account information are included.

Verification:

- `npm run check:types`, `npm run lint`, `npm run check:format`: each exit 0.
- `npm test`: exit 0, 64 files / 362 tests passed, including damaged preference
  fallback checks for the three new switches.
- `npm run test:browser -- --config .local/playwright.developer.config.ts tests/browser/developer-menu.spec.ts tests/browser/artwork-color.spec.ts`:
  exit 0, all 7 passed. Added 1080p/4K coverage for actual outline effects,
  persistence, absence of page-motion mutations while transitions are disabled,
  actual catalog requests and refresh failure, reset, copied diagnostic contents
  and clipboard failure. Existing placement, tint and dismissal checks pass.
  Ignored local configuration runs on ports 5273/4273 and ran `npm run build`
  successfully before starting the preview server.
- `git diff --check` and `git diff --cached --check`: exit 0.

Physical TV acceptance remains under the existing visual-overhaul backlog.

## Developer popover refinement — 2026-12-17

Supersedes the original developer menu's centered modal and configurable corner.

- [x] Centered the floating icon by overriding the shared button SVG margin;
  reduced the button to 3rem and fixed it to the bottom right. Removed the
  corner selector and preference; old persisted corner values are ignored.
- [x] Replaced the modal/scrim with a compact, anchored popover. Diagnostics
  expand on demand. Outside click, trigger toggle, Close and Back dismiss it;
  directional focus, Tab wrapping and focus return remain supported.
- [x] Added a reusable Switch component using the existing toggle styling,
  with `role="switch"`, `aria-checked`, and associated label/description. Used
  it for developer-button enablement and all three developer appearance controls.

Verification:

- `npm run check:types`, `npm run lint`, `npm run check:format`: each exit 0.
- `npm test`: exit 0, 64 files / 362 tests passed.
- `npm run test:browser -- --config .local/playwright.developer.config.ts tests/browser/developer-menu.spec.ts tests/browser/artwork-color.spec.ts`:
  exit 0, all 5 passed. 1080p/4K checks assert the icon is centered within 1px,
  popover sits above and aligns with the button, no modal scrim/corner controls
  remain, switches persist, diagnostics expand, and dismissal/focus paths work.
  Ignored local config uses isolated ports 5273/4273 and successfully runs
  `npm run build` before starting the preview server.
- `git diff --check` and `git diff --cached --check`: exit 0.
- Development server remains on port 5173 from this worktree; HTTP check returned
  200. No physical TV deployment or acceptance claimed.

## Floating developer menu — 2026-12-16

- [x] Added Settings → Developer tools with an opt-in floating button and
  bottom-left/bottom-right position. Preferences survive reload and malformed
  stored values fall back safely. Covered by the browser and storage checks below.
- [x] Added a developer dialog with persistent Background tint, Reduce motion,
  and Larger interface text toggles. Tint changes both Home and Details to the
  neutral canvas and restores artwork colors when re-enabled. Kept the button
  out of playback and playback dialogs. Shared dialog styling, directional
  focus scope, Tab wrapping, Back dismissal and focus return are retained.
- [x] Added refreshable diagnostics: host, page, viewport/pixel ratio, browser
  connectivity, language, playback provider and catalog cache/fetch/error counts.
  Diagnostics expose no credentials or provider stream URLs.

Verification:

- `npm run check:types`: exit 0.
- `npm run lint`: exit 0.
- `npm run check:format`: exit 0, all matched files formatted. An initial run
  flagged the temporary browser config; it was formatted before the passing run.
- `npm test`: exit 0, 64 files / 362 tests passed, including damaged developer
  preference fallback coverage.
- `npm run test:browser -- --config playwright.developer.config.ts tests/browser/developer-menu.spec.ts tests/browser/artwork-color.spec.ts`:
  exit 0, all 5 passed. Covered opt-in/default-off, both corners, tint on Home
  and Details, persistence/reload, accessibility settings, diagnostics, Tab and
  directional scope, Escape, Close and focus return at 1920×1080 and 3840×2160.
  Temporary config overrode development/preview ports to 5273/4273 because
  the normal port 5173 was occupied. Its web server also ran `npm run build`
  successfully. The temporary config was removed after verification.
- Initial `npm run test:browser -- tests/browser/developer-menu.spec.ts tests/browser/artwork-color.spec.ts`
  could not start because port 5173 was in use; the isolated-port run above
  resolved this without touching the other session.
- `git diff --check` and `git diff --cached --check`: exit 0.

No TV deployment or physical acceptance claimed. Physical checks remain in
[the visual-overhaul backlog](backlog.md#36-cinesphere-visual-overhaul).

## Playback fixes main integration — 2026-12-16

Integrated playback fixes from `2505473` with main at `7c751e8`.
The completed-work archive had simultaneous insertions. Both records were
retained. Application changes merged without conflicts.

- [x] `npm run check:types && npm run lint && npm run check:format && npm test && npm run build`
  exited 0. All 365 unit tests passed in 64 files. The web build retained its
  existing chunk-size warning.
- [x] `npm run test:browser -- --config .local/playwright.playback-merge.config.ts tests/browser/vidy-resume.spec.ts tests/browser/viewing-flows.spec.ts tests/browser/shared-page-transition.spec.ts tests/browser/page-transition.spec.ts tests/browser/phone-commands.spec.ts tests/browser/library-commands.spec.ts`
  exited 0 with all 51 tests passing. The ignored local config used port 5298.
  Covers the playback regressions with current CSS transitions and phone keys.
- [x] `DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' npm run test:native`
  exited 0 with 1,142 integration and 37 policy/bounds checks passing.
- [x] `DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' npm run test:direct`
  exited 0 with all 62 tests passing.
- [x] `git diff --check` and `git diff --cached --check` exited 0.

Local integration only. Physical TV and provider acceptance remain open.

## Native stream handoff, seek progress and episode Undo — 2026-12-16

- [x] Play and Play/Pause preserve an in-flight native capture while loading
  and while the provider page is active. Each key reproduced a failure before
  the guard. `npm run test:native` then passed 1,142 Direct integration checks
  and 37 policy and bounds checks, including successful handoff, the original
  95-second timeout, Back and ordinary provider reload.
- [x] Saving progress and recovering a stream now use the same confirmed
  sample. A pending seek still previews its destination. Pause, Back, periodic
  saving and retry no longer accept a stalled seek to 11.85 seconds in a
  12-second episode. A completed seek followed immediately by pause saves its
  destination. The separate startup clock-crossing investigation stays open
  in [backlog item 30](backlog.md#30-require-actual-seek-confirmation).
- [x] Continue Watching snapshots an episode's stored progress and history in
  the mark transaction. Undo restores both together, including absent history,
  an explicit unwatch or a prior completion. `npm test -- tests/show-tracking.test.ts -t 'undoes marking an episode watched'`
  went from two failures to all three cases passing. The browser now shows
  Resume and 14 minutes left after reload. Three local transaction-abort
  checks also preserved the previous state and allowed Undo to be retried.
- [x] All six new browser checks failed against the original app at `e0593d2`.
  `npm run test:browser -- --config /tmp/cinesphere-playback-fixes.XTjOZ9VY/episode.config.ts tests/browser/vidy-resume.spec.ts tests/browser/viewing-flows.spec.ts -g 'stalled-seek|completed-seek|undoing an episode completion' --workers=3 --fully-parallel --repeat-each=3`
  passed all 18 runs with the fixes. Three repeats of the original Chromium
  probe also kept the saved position below one second while seeking into
  unavailable HLS fragments.
- [x] `npm run check:types && npm run lint && npm run check:format && npm test`
  exited 0 with 364 tests passing in 63 files. `npm run build:direct` exited 0
  with zero native warnings or errors and the existing Vite chunk-size warning.
  `unzip -tq artifacts/CineSphere-Direct-0.1.0-dev.tpk` exited 0 and the native,
  web and phone digests matched the embedded manifest.
- [x] `npm run test:direct` passed all 62 tests. `git diff --check` exited 0.

The full browser suite remains red. Port 5173 was in use, so a temporary
config ran the worktree on 5189 and kept the build preview on 4173.
`npm run test:browser -- --config /tmp/cinesphere-playback-fixes.XTjOZ9VY/browser.config.ts --workers=4`
exited 1 twice, with 343 then 342 of 345 passing. All new checks passed both
times. The same three failures reproduced on an unmodified archive of
`e0593d2` and remain in the [backlog](backlog.md).

| Browser check | Baseline result | Backlog |
| --- | --- | --- |
| `phone-commands.spec.ts:149` | 3/3 failed. Down reached Details before Home regained focus after Back. Reduced motion restored the intended behavior. | 53 |
| `ui-refinement.spec.ts:229` | 3/3 failed. The first episode ended at 1154.73px in a 1080px viewport. | 37 |
| `library-commands.spec.ts:4` | 1/6 failed before the duplicate Save clicks because the button had yet to mount. | 54 |

Verification used local fixtures and the .NET 6 SDK from the main checkout.
No live provider, physical TV or phone acceptance was performed. No deployment.

## CSS transition main integration — 2026-12-16

Merged `feat/shared-page-transition` through `d113e73` with main's `e0593d2`
collection-focus fix. The only conflict was simultaneous archive insertions;
both records were retained. No application conflict or extra source edit.

Verification of the combined tree:

- `npm test`: exit 0, 63 files / 361 tests passed.
- `npm run check:types`, `npm run lint`, `npm run check:format`,
  `npm run build`: each exited 0; build retained the existing large-chunk warning.
- `npm run test:browser -- --config .local/playwright.transition-merge.config.ts tests/browser/shared-page-transition.spec.ts tests/browser/page-transition.spec.ts tests/browser/collections.spec.ts`:
  exit 0, 25 passed (17.3s), including the collection-focus regression and all
  CSS transition cases. Ignored local config used port 5188.
- `git diff --check` and `git diff --cached --check`: exit 0.

At the user's request, preserved the uncommitted review notes in the main
checkout at `.superpowers/sdd/2026-12-16-shared-home-details-transition/`.
Timing/build/browser logs were preserved in `artifacts/transition-performance/`.
Moved the active dev server to main using
`npm run dev -- --port 5187 --strictPort`; Vite reported ready at
`http://127.0.0.1:5187/`. Remove the merged task worktree and branch after the
merge commit is confirmed; preserve other worktrees and the pre-existing
untracked `.worktrees/`. No push or additional TV deployment.

## Short collection focus below the cast toggle — 2026-12-16

- [x] Fixed Down navigation from the cast toggle skipping a collection shelf
  with fewer than four items. Spatial navigation now balances the forward edge
  gap against lateral offset instead of applying a fixed overlap penalty, so
  the nearer short collection row is entered before More like this while
  existing column, header, shelf and short-row ordering is preserved.
- [x] Added unit coverage for three-item and single-item rows below an off-axis
  toggle, plus a browser regression with twelve cast members, three collection
  films, and six recommendations at 1920×1080. The browser check failed before
  the fix and passed afterward.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`,
  `npm test` (361 passed), `npm run build` and `git diff --check` passed
  (exit 0). Build retained the existing large-chunk warning.
- [x] `npm run test:browser -- --config .local/playwright.focus.config.ts tests/browser/collections.spec.ts tests/browser/cast-showcase.spec.ts tests/browser/details-layout.spec.ts tests/browser/couch-remote.spec.ts tests/browser/scroll-navigation.spec.ts tests/browser/home-spotlight.spec.ts tests/browser/search-discovery.spec.ts tests/browser/browse.spec.ts tests/browser/focus-scope.spec.ts --workers=2`
  passed all 60 tests (exit 0). A broader 15-spec navigation run passed 98
  tests with one unrelated pre-existing timing failure in
  `library-commands.spec.ts` reproduced with the unchanged `HEAD` navigation
  code. The temporary config used port 5287 and was removed after verification.

No physical TV acceptance or deployment claimed.

## CSS Home/Details motion everywhere — 2026-12-16

Replaces the native View Transitions implementation below following the user's
“just css everywhere” decision. No `startViewTransition` calls or
`::view-transition` CSS remain in application source. Routes update synchronously;
the incoming page fades for 180ms. Matching visible, ready artwork uses CSS
translate/scale and opacity for 240ms on ordinary decorative clones of the
composite backdrop and logo. There are at most two artwork pairs; no outgoing
page or controls are cloned. The header stays live and stationary.

Clones preserve artwork tint variables, strip IDs and remote focus markers, and
live in a clipped, pointer-transparent, aria-hidden/inert overlay. The real
artwork keeps its layout geometry while hidden. Animation completion, a new
navigation, app motion/playback changes, unmount and a one-second safety timeout
remove the layers and restore artwork. Reduced motion bypasses motion; browsers
without the native API use the same CSS path. Failed/missing/off-screen artwork
and other titles keep the page fade. Scroll and focus remain owned by existing
route memory and focus handling.

A data attribute activates the page fade without changing its class-based scroll
identifier or letting React's loading-state class updates erase the animation.
The first browser run exposed this issue: 10/16 passed, with four exact-scroll
failures and two animation-observation races. Fixed the identifier and observation
race; the next 16-test run passed. Added four geometry checks; initial versions
sought to animation completion and lost their layers to legitimate cleanup.
They now sample both endpoints atomically, just before completion. One overlapping
rerun was rejected because port 5188 was occupied and disturbed the first run's
ignored trace output; all final runs were sequential.

Verification in the dedicated transition worktree:

- `npm run check:types`, `npm run lint`, `npm run check:format`: each exited 0
  after the final test changes.
- `npm test`: exit 0, 63 files / 359 tests passed.
- `npm run test:browser -- --config .local/playwright.verify.config.ts tests/browser/shared-page-transition.spec.ts tests/browser/page-transition.spec.ts`:
  exit 0, **20 passed (15.3s)**. Covers 1080p/4K, normal/large text, actual
  shared-artwork start/end bounds, loaded/failed assets, scrolled returns, focus,
  exact scroll, rapid Back, reduced motion and unavailable/throwing native APIs.
  The ignored config uses isolated port 5188.
- `DIRECT_DOTNET='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' TIZEN_CLI=/Users/hammeradam/tizen-studio/tools/ide/bin/tizen SDB_CLI=/Users/hammeradam/tizen-studio/tools/sdb npm run build:tv`:
  exit 0. Web/phone bundles, **1,129 native HTTP integration checks**, **37 native
  policy/bounds checks**, native package build, signing, install, launch, startup
  health and installed-build identity verification passed. Build ID
  **`5fbf195a5a3a181b`** on QE65S90FATXXH. Source manifest uses parent `f86c6a3`
  with dirty=true for the pending CSS change; the application source has not
  changed since that build. Later edits were tests and documentation only.
  Native tick age 16ms and app heartbeat age 334ms at startup verification.
- `git diff --check` and `git diff --cached --check`: exit 0.

Build output is ignored in `artifacts/transition-performance/css-tv-build.log`;
final browser output is `artifacts/transition-performance/css-browser.log`.
The [plan](superpowers/plans/2026-12-16-css-page-motion.md) supersedes the native
plan/spec. The [earlier measurements](reviews/2026-12-16-tv-transition-performance.md)
apply to the discarded native snapshot path. No new frame-rate or latency
measurement, provider check, or physical smoothness acceptance is claimed.
User sign-off remains open in backlog #36.

## Shared Home/Details backdrop-layer and logo transition — 2026-12-16

- [x] Opening the Home hero now shares its visible composite spotlight
  backdrop layer and ready title logo with the matching Details backdrop layer
  and logo using native view transitions. The backdrop layer wraps the cover
  image and gradient together (`.hero-visual` on Home, `.detail-background` on
  Details) so they move as one snapshot; both cover images use `center 42%`
  focus. Shared groups animate for 240ms with `cubic-bezier(0.2, 0, 0, 1)`
  while the page crossfade stays 180ms. Sharing requires the Home hero media
  key to match Details, both old and new elements to exist and be on screen,
  and both cover images to be loaded (`complete && naturalWidth > 0`); title
  logos retain their `data-ready` guard. Different-title cards, scrolled Home,
  scrolled Details returns, missed logos, missing/failed backdrops, remembered
  non-zero Home scroll and return-to-scrolled-Details (a defensive guard:
  `open()` always creates a fresh Details route, so `restoreScroll` on Details
  is currently a no-op) fall back to the current behavior. Transient
  `.vt-shared-backdrop` / `.vt-shared-title` classes are cleared on finish,
  transition completion, interruption and catch/fallback. Reduced motion and
  unsupported or throwing `startViewTransition` keep the existing immediate
  path, and the header stays live outside the page snapshots.
- [x] Browser review history: an initial bare-image shared backdrop was
  rejected because the gradient stayed in the page snapshot and the crops
  jumped; a title-only revision was approved as better, then superseded by the
  composite backdrop-layer implementation above.
- [x] Added browser guard coverage in
  `tests/browser/shared-page-transition.spec.ts` for composite backdrop + logo
  forward and reverse moves, a different-title card, scrolled Home open and
  Back, scrolled Details return, failed logo leaving the backdrop shared,
  failed Home backdrop leaving only the logo shared, and a Details backdrop
  failing after Home loaded, plus cleanup assertions in
  `tests/browser/page-transition.spec.ts` for the same-task open/Back test and
  bypass modes. Guard tests wait for route focus to settle and scope
  crossfade-duration checks to `::view-transition` animations so unrelated
  focus-feedback transitions do not mask the result.
- [x] Verification used the ignored worktree-local Playwright config
  `.local/playwright.verify.config.ts` on port 5188 because port 5173 is
  occupied by an unrelated checkout's dev server and port 5187 hosts the
  branch dev server; local configs are not committed.
- [x] Composite-layer focused browser run:
  `npm run test:browser -- --config .local/playwright.verify.config.ts tests/browser/shared-page-transition.spec.ts tests/browser/page-transition.spec.ts`
  exited 0 with **16 passed (22.4s)**. `npm run check:types`,
  `npm run lint`, `npm run check:format`, `git diff --check`, and `npm test`
  (after final revision) passed; see commit evidence.
- [x] Physical QE65S90F acceptance remains a user check; it was not marked
  passed.

## Details labels and Home footer — 2026-12-16

- [x] Restored the removal from `1ce35f1` and added browser coverage that
  movie and series Details start with the title. Removed the Home footer
  logo and slogan, leaving a centered Browse movies shortcut.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`,
  `npm test` (359 passed) and `git diff --check` passed (exit 0).
- [x] `npm run test:browser -- --config playwright.labels.config.ts tests/browser/home-spotlight.spec.ts tests/browser/details-layout.spec.ts tests/browser/collections.spec.ts`
  passed all 20 tests (exit 0), including navigation to Movies. Port 5173
  was occupied on rerun, so the temporary config used 5278 and 4278 and
  was removed afterward.

## Cast/collections integration and follow-up ideas — 2026-12-16

- [x] Recorded the five requested ideas in backlog items 38–42: selectable cast
  filmographies, collection progress/next unwatched, A quick watch, trailers
  and director shelves, each with a concrete completion condition.
- [x] Integrated main through `f94fa9f` (Search discovery, catalog skeletons and
  Home/Details transitions). Preserved both branches' completed-work evidence
  while resolving the archive conflict; shared Card and Details changes merged
  without dropping collection, cast or navigation behavior.
- [x] Combined-result `npm run check:types`, `npm run lint`, `npm test`,
  `npm run check:format`, `npm run build` and `git diff --check` passed
  (exit 0). All 359 unit tests passed; the build retained its existing
  large-chunk warning.
- [x] `npm run test:browser -- --config playwright.integration.config.ts tests/browser/collections.spec.ts tests/browser/cast-showcase.spec.ts tests/browser/details-layout.spec.ts tests/browser/page-transition.spec.ts tests/browser/search-discovery.spec.ts tests/browser/catalog-skeleton.spec.ts`
  passed all 44 checks (exit 0). Temporary config reused dev port 5187 and
  started preview on 4187, and was removed after verification. Covers the new
  cast/collection features with main's loading, Search and transition changes.

The five proposed features remain open in the backlog. Physical-device/provider
acceptance is not inferred from these local checks. Local integration only;
no push or deployment requested.

## Movie collection shelves — 2026-12-16

- [x] Movie details now show More in this collection before More like this,
  with the localized collection name and the other movies in release-date
  order. The current movie is excluded, duplicate IDs are removed, and undated
  movies sort last. Empty/single-film collections have no shelf. Selecting a
  film opens its details using existing card/remote navigation.
- [x] Added watched labels derived from the latest local progress record,
  preserving saved-list markers. Optional collection metadata is validated
  without breaking existing titles or malformed/null collection references.
- [x] Loads the collection endpoint separately, scoped by catalog connection
  and language, forwards cancellation, and persists checked collection results
  in the existing bounded cache. Moving between films in the same collection
  reuses its query. Optional request failures show a local retry without
  blocking movie details or raising a global connection banner.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`,
  `npm run build`, `npm test` and `git diff --check` passed (exit 0).
  Unit tests: 359 passed, including six new collection metadata, sorting,
  deduplication, cancellation, local-failure and persistence checks. Build
  retained the existing large-chunk warning.
- [x] `npm run test:browser -- --config playwright.collection.config.ts tests/browser/collections.spec.ts tests/browser/details-layout.spec.ts tests/browser/cast-showcase.spec.ts`
  passed all 15 tests (exit 0). Collection checks cover watched labels,
  release ordering, navigation/cache reuse at 1920 and 900px, local retry and
  hiding absent/single-film collections. Initial run: 13 passed, 2 failed due
  to a test fixture calling saveProgress; corrected to the existing
  setProgress storage API. Temporary config reused dev port 5187 and started
  preview on 4187, and was removed after verification.

Available in the running dev server on port 5187. Real-provider/physical TV
acceptance is unverified; no deployment was performed.

## Circular cast toggle and downward focus — 2026-12-16

- [x] Replaced the cast toggle text with a centered arrow in a circular button.
  The arrow points down to expand and up to collapse, with accessible labels
  and expanded state preserved.
- [x] Fixed Down navigation skipping the toggle in favor of horizontally
  aligned controls below it. The Details actions provide a default downward
  route to the cast toggle. Individual control routes retain priority, so
  Browse episodes still navigates directly to the episodes. If there is no
  cast toggle, normal spatial navigation applies.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`,
  `npm run build`, `npm test` and `git diff --check` passed (exit 0).
  Unit tests: 353 passed. Build retained the existing large-chunk warning.
- [x] `npm run test:browser -- --config playwright.cast.config.ts tests/browser/cast-showcase.spec.ts tests/browser/details-layout.spec.ts`
  passed all 11 tests (exit 0), including Down from Play, My List and Mark as
  watched to the toggle at 1920, 900 and 390px, circular icon-only styling,
  accessible expand/collapse states and existing layout checks. Temporary config
  reused dev port 5187 and started preview on 4187; removed after verification.

Dev server remains on 5187. No physical TV acceptance or deployment claimed.

## Expandable cast preview — 2026-12-16

- [x] Cast now starts with one full row and an 80%-height preview of the second
  row faded to transparent. A centered Show all cast button expands the grid;
  Show less restores the preview. The toggle is omitted when everyone fits in
  one row, exposes its expanded state and retains keyboard focus. Hidden rows
  are excluded from the accessibility tree until expansion.
- [x] Measures actual grid rows and updates on resizing/text-size changes so
  names can wrap without clipping the first row. Opening another title resets
  expansion. Existing portrait and saved-cast behavior is preserved.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`,
  `npm run build` and `git diff --check` passed (exit 0). Build retained the
  existing large-chunk warning.
- [x] `npm run test:browser -- --config playwright.cast.config.ts tests/browser/cast-showcase.spec.ts tests/browser/details-layout.spec.ts`
  passed all 11 tests (exit 0), covering the preview, gradient, centered toggle,
  keyboard expansion/collapse and existing cast/episode layouts at 1920, 900 and
  390px with normal and large text. The initial run had 8 passes and 3 failures
  because the test locator used only the collapsed button label; the locator
  was corrected to follow both labels. The temporary config reused the dev
  server on 5187 and started preview on 4187, then was removed.

Dev server remains available on port 5187. Physical TV acceptance is unverified;
no deployment was performed.

## Cast portraits and character names — 2026-12-16

- [x] Replaced the comma-separated Starring text with a responsive Cast section:
  up to 12 cast members in TMDB order, circular portraits on the left, actor
  names and character names alongside. Missing or failed portraits show a
  neutral person icon; absent character names leave the actor name visible.
- [x] Preserved the existing string-based cast data for saved titles. Added
  optional structured cast metadata to TMDB decoding, normalization and stored
  media validation; no extra TMDB requests are required.
- [x] Baseline `npm test` passed 351 tests. After implementation `npm test`
  passed all 353 tests, including movie/TV mapping, nullable metadata, the
  12-person limit, stored metadata round trips and legacy cast validation.
- [x] `npm run check:types` and `npm run lint` passed (exit 0). The first type
  check caught a fallback-array inference error, corrected with an explicit
  CastMember array type before the successful checks.
- [x] `npm run test:browser -- --config playwright.cast.config.ts tests/browser/cast-showcase.spec.ts tests/browser/details-layout.spec.ts`
  passed all 8 tests (exit 0). The temporary worktree-local config used ports
  5187/4187 because the default 5173 was occupied, and was removed afterwards.
  The initial default-port invocation could not start; the first alternate-port
  attempt encountered the type error above. Successful browser coverage checks
  portraits beside names at 1920, 900 and 390 CSS pixels, normal/large text,
  missing/broken portraits, plus existing episode and season layout checks.
  The configured browser server also ran `npm run build` successfully.
- [x] `npm run check:format`, standalone `npm run build` and
  `git diff --check` passed (exit 0). Build reported the existing large-chunk
  warning.

Physical TV acceptance has not been claimed. No deployment was performed.
## Catalog skeleton loading — 2026-12-16

- [x] Reviewed the interrupted skeleton-only diff in the old design worktree
  against base `b6c3a77`; left that worktree untouched. Adapted only Home,
  Browse, Search, Details episode loading and catalog skeleton CSS.
- [x] Added shared static `CatalogSkeleton` layouts with a visible status message,
  decorative `aria-hidden` placeholders, and no focusable fake controls. Posters
  reserve 2:3 artwork plus captions; episodes reserve 16:9 artwork at the current
  23% card width. Search follows the keyboard's four/six-column layout. Home
  reserves its 75vh spotlight and 7.5rem title box. Existing title logo
  prefetch/persistence, background tints, card focus, Details hierarchy, season
  controls, episode badge and Continue Watching behavior are preserved.
- [x] Added 12 delayed-response and failure/retry browser checks for all four
  loading screens, including focus, decorative accessibility, static artwork,
  proportions and replacement with real results. Reviewed all ten screenshots
  with `view_image` at 1920×1080 and 3840×2160.

Verification in branch `t3/catalog-skeleton-loading`:

- `npm ci` exited 0 with TypeScript peer-dependency warnings and seven audit
  findings (one moderate, five high, one critical); dependency triage remains
  in backlog item 35. No dependency files changed.
- `npm run check:types`, `npm run lint`, `npm run check:format`, `npm test` and
  `npm run build` each exited 0. Unit tests: 351 passed across 62 files. Web
  build: both Turbo tasks succeeded, with the existing chunk-size warning.
- Browser commands used ignored worktree-local config
  `.local/playwright.skeleton.config.ts`, serving this checkout on
  `http://127.0.0.1:5273` with `--strictPort`, `reuseExistingServer: false`, and
  the repository's normal 1920×1080 default viewport. No other server was
  stopped. An initial config launch exited 1 because URL-encoded spaces made
  its server cwd invalid; decoding with `fileURLToPath` corrected the config.
- `npm run test:browser -- --config .local/playwright.skeleton.config.ts tests/browser/catalog-skeleton.spec.ts --workers=2`
  exited 0: all 12 passed.
- `npm run test:browser -- --config .local/playwright.skeleton.config.ts tests/browser/catalog-skeleton.spec.ts tests/browser/browse.spec.ts tests/browser/catalog-polish.spec.ts tests/browser/details-layout.spec.ts tests/browser/details-requests.spec.ts tests/browser/home-spotlight.spec.ts tests/browser/title-logo.spec.ts tests/browser/artwork-color.spec.ts tests/browser/continue-watching.spec.ts tests/browser/remember-place.spec.ts tests/browser/ui-refinement.spec.ts tests/browser/cleaner-viewing.spec.ts --workers=3`
  exited 1: 95 passed, one pre-existing loaded-layout failure in
  `ui-refinement.spec.ts:229` (“series without backdrop artwork puts episodes
  within the first screen”). Its first episode card ends at 1201.734375px
  instead of within 1080px. All skeleton and title-logo/badge regression checks
  passed. The wider run also logged one nonfatal Vite `[object Event]` error.
- Baseline: temporarily reversed only this thread's five tracked source diffs,
  ran `npm run test:browser -- --config .local/playwright.skeleton.config.ts tests/browser/ui-refinement.spec.ts --grep 'series without backdrop artwork' --workers=1 --output=test-results/skeleton-baseline`,
  then restored the exact source patch. The command exited 1 on unmodified base
  source at the identical 1201.734375px bound. The follow-up remains open in
  backlog item 36; no accepted heading/layout behavior was changed to satisfy
  this unrelated assertion.
- `git diff --check` and `git diff --cached --check` exited 0 after final review.

Screenshots (ignored artifacts in this worktree; `1x` = 1080p, `2x` = 4K):

- `artifacts/catalog-skeleton/home-1x.png`, `home-2x.png`.
- `artifacts/catalog-skeleton/browse-1x.png`, `browse-2x.png`.
- `artifacts/catalog-skeleton/episodes-1x.png`, `episodes-2x.png`.
- `artifacts/catalog-skeleton/search-open-1x.png`, `search-open-2x.png`.
- `artifacts/catalog-skeleton/search-closed-1x.png`, `search-closed-2x.png`.

Failure evidence is in `test-results/skeleton/ui-refinement-series-witho-1d467-des-within-the-first-screen/`
and the matching directory under `test-results/skeleton-baseline/` (screenshot,
trace and error context). Physical TV/provider acceptance was not performed.
The original remaining UI items stay open in backlog item 36.

## Episode number badge clears progress bar — 2026-12-16

- [x] Raised the Details episode number badge
  (`src/styles/features-details.css`) above the episode progress bar; the
  badge previously ended 3px inside the bar at 1080p. The badge keeps its
  bottom-left anchor on cards with and without progress.
- [x] Added a browser check in `tests/browser/details-layout.spec.ts` that
  seeds episode progress and asserts the badge clears the bar at normal and
  large text.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format` and
  `git diff --check` passed.
- [x] `PLAYWRIGHT_REUSE_SERVER=1 npx playwright test tests/browser/details-layout.spec.ts`
  passed all five checks, including the new overlap regression test. Physical TV
  acceptance remains open.

## Title logo prefetch and stable title box — 2026-12-16

- [x] Measured the reported jump: the Details heading grew from an 81.75px text
  line to a 180px logo and moved the facts below it down 98.25px. The heading
  now reserves the 7.5rem logo box from the first paint and stacks the text and
  logo in one grid cell, so the swap no longer moves nearby content.
- [x] Prefetches a card's localized logo lookup and image on focus or pointer
  enter, so Details opens with the logo already warm instead of flashing text.
- [x] Moved the logo lookup into the `catalog` query namespace and added it to
  the persisted catalog schema. The lookup now survives restarts for the same
  hour as other catalog data. The image bytes were already HTTP-cacheable
  (TMDB sends `Cache-Control: public, max-age=31919000`); the missing cache was
  the lookup, which ran on every cold start, plus the image request only
  starting at navigation time.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format` and
  `git diff --check` passed. `npm test` passed 351 tests. `npm run build`
  passed with the existing chunk-size warning.
- [x] `npx playwright test` with a worktree-local config against the local Vite
  server passed the two new title-logo checks (prefetch on focus; zero movement
  while the logo loads) and all eight `home-spotlight` checks.
- [x] `details-layout`, `catalog-polish` and `artwork-color` passed all 12
  checks, and `app` passed all 14 checks including the built preview.
- [x] Merged into `main` as `9432438`. On `main`, `npm run check:types`,
  `npm run lint`, `npm run check:format` and `npm test` (351 tests) passed, and
  `npx playwright test tests/browser/title-logo.spec.ts tests/browser/details-layout.spec.ts`
  passed all 6 checks. The task worktree and branch were removed after the merge.
- [x] Physical TV acceptance: signed off by the user on 2026-12-16. The heading
  no longer flashes placeholder text or moves nearby content while a wide
  localized logo loads, and the logo lookup returns from the persisted catalog
  cache after a restart.

## Smarter Continue Watching — 2026-12-15

- [x] Added the saved episode name below the series title, retaining season,
  episode and remaining time. Long names truncate on one line while the
  accessible description contains the full name. Missing names omit the extra row.
- [x] Added an amber play cue on focused resume cards. Movie captions, saved
  playback positions, zoom-only focus and management actions remain intact.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format` and
  `git diff --check` passed. `npm run build` passed with a chunk size warning.
- [x] `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- --workers=3 --output=/tmp/cinesphere-smarter-continue continue-watching home-spotlight remember-place viewing-flows`
  passed 29 existing checks. Two new checks exposed nondeterministic test seed
  ordering. A captured seed timestamp corrected their ordering.
- [x] `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- --workers=2 --output=/tmp/cinesphere-smarter-continue-retry continue-watching`
  passed all nine resume tests, including long/missing episode names, accessible
  descriptions, play cue focus, and caption/progress separation at 1080p and 4K.
- [x] `npm run test:browser -- --config artifacts/continue-pass/playwright.config.ts`
  passed both local large-text screenshot checks. Reviewed the movie, named
  episode and missing-name cards at 1080p and 4K. Physical TV acceptance remains open.

## Details labels and season selector — 2026-12-15

- [x] Kept the rating star and numeric score, removed the denominator, source
  and vote count, and removed the recommendation shelf source subtitle.
- [x] Replaced the season strip's fixed 54.25rem cap with a flexing width.
  It fills the remaining Episodes heading space and retains horizontal
  scrolling when all seasons cannot fit.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`
  and `git diff --check` passed. `git diff --cached --check` passed before committing. `npm run build` passed with a chunk size warning.
- [x] `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- --workers=3 --output=/tmp/cinesphere-details-corrections details-layout couch-remote viewing-flows show-tracking catalog-polish`
  passed all 28 tests. The new twelve-season regression verifies available
  width, remote reachability, selected state and focus-ring clearance at
  1080p and 4K.
- [x] `npm run test:browser -- --config artifacts/details-corrections/playwright.config.ts`
  passed both local screenshot checks. Reviewed the initial and last season
  layouts. Physical TV acceptance remains open.

## Details hierarchy — 2026-12-15

- [x] Grouped metadata and rating in a compact facts area, set a readable
  synopsis measure, separated credits with a quiet rule and consistent columns,
  and aligned season controls beside Episodes. Narrow layouts use the full
  text width with a stronger artwork shade. Existing logos, tint and popover remain.
- [x] Fixed the popover losing focus when its active row became disabled during
  a bulk history save. Guarded aria-disabled rows preserve focus and keep Undo
  reachable. Existing layout tests now delay storage completion to verify it.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`
  and `git diff --check` passed. `git diff --cached --check` passed before committing.
  `npm test` passed 350 tests. `npm run build` passed with a chunk size warning.
- [x] `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- --workers=3 --output=/tmp/cinesphere-details-browser details-layout couch-remote viewing-flows show-tracking home-spotlight`
  passed all 29 tests after the popover focus fix.
- [x] `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- --workers=2 --output=/tmp/cinesphere-details-save details-layout`
  passed both extended pending-save regression checks.
- [x] `npm run test:browser -- --config artifacts/details-pass/playwright.config.ts`
  passed six local movie/series layout checks at 1080p, 4K and 900px with
  larger text. Reviewed movie, series and narrow screenshots. Physical TV
  acceptance remains open.

## Cleaner header — 2026-12-15

- [x] Removed the technical TMDB label, aligned Search and Settings as matching
  icon buttons, and centered main navigation independently of the side controls.
  Preserved accessible names, current-page markers and remote focus clearance.
- [x] Narrow windows at 1100px or below place navigation on a second row.
  Reviewed 1080p and 900px screenshots with larger text. Local checks also
  verified 4K layout, no button overlap, centered navigation, matching utility
  button dimensions and Search-to-Settings remote focus.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`
  and `git diff --check` passed. `npm run build` passed with a chunk size warning.
- [x] `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- --workers=3 ui-refinement app remember-place couch-remote`
  passed all 40 tests.
- [x] `npm run test:browser -- --config artifacts/home-pass/playwright.config.ts cleaner-header.spec.ts`
  passed all three local layout and screenshot checks. Physical TV acceptance
  remains open.

## Zoom-only focus and search captions — 2026-12-15

- [x] Removed card and caption lift. Focus retains the 2.5% image zoom.
  Removed the selected search title overlay and restored captions below artwork.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`,
  `git diff --check` and `git diff --cached --check` passed.
  `npm test` passed 350 tests. `npm run build` passed with a chunk size warning.
- [x] `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- --workers=3 home-spotlight couch-remote continue-watching catalog-polish ui-refinement remember-place`
  passed all 46 tests. Reviewed the search caption screenshot.
- [x] `npm run test:browser -- --config artifacts/home-pass/playwright.config.ts zoom-only.spec.ts`
  passed both local 1080p and 4K checks for zoom, stationary captions and
  app/system reduced motion. Physical TV acceptance remains open.

## Card focus animation — 2026-12-15

- [x] Focused media and episode cards lift their artwork and captions by
  0.125rem and zoom the image by 2.5%. The focus ring appears immediately.
  Button geometry stays fixed for remote navigation and pointer interaction.
- [x] Both the app and operating system reduced-motion preferences disable
  all card movement. No permanent compositor layers are added.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`,
  `git diff --check` and `git diff --cached --check` passed.
  `npm run build` passed with a chunk size warning.
- [x] `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- --workers=3 home-spotlight couch-remote continue-watching catalog-polish ui-refinement remember-place`
  passed all 46 tests after keeping the search card's interactive bounds fixed.
- [x] `npm run test:browser -- --config artifacts/home-pass/playwright.config.ts card-motion.spec.ts`
  passed both local 1080p and 4K checks for lift, shelf clearance, navigation
  and app/system reduced motion. Reviewed the focus screenshot.
  Physical TV acceptance remains open.

## Artwork background colors — 2026-12-15

- [x] Home and Details derive a restrained dark background and artwork fade from
  a 16×16 sample of the backdrop or poster. A bounded cache reuses samples.
  Transparent, white and black pixels are excluded. Sampling failures retain
  the neutral theme and do not block navigation.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`,
  `git diff --check` and `git diff --cached --check` passed.
  `npm test` passed 350 tests. `npm run build` passed with a chunk size warning.
- [x] `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- --workers=3 artwork-color home-spotlight details-layout catalog-polish viewing-flows`
  passed 25 tests, including warm and cool colors, failed sampling and focus
  across Home-to-Details navigation.
- [x] `npm run test:browser -- --config artifacts/home-pass/playwright.config.ts artwork-color.spec.ts`
  passed both local screenshot checks. Reviewed Home and Details at 1080p and
  4K with downloaded Dune artwork and mocked catalog data. Physical TV
  acceptance remains open.

## Details title logos — 2026-12-15

- [x] Extracted Home's title artwork into MediaTitle and reused it on Details.
  The two views share logo caching, localized lookup, accessible headings
  and readable text while artwork is unavailable or fails.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`,
  `git diff --check` and `git diff --cached --check` passed.
  `npm test` passed 348 tests. `npm run build` passed with a chunk size warning.
- [x] `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- --workers=3 home-spotlight details-layout catalog-polish viewing-flows`
  passed all 22 tests, including Home-to-Details artwork, failed-image fallback
  and Play focus.
- [x] `npm run test:browser -- --config artifacts/home-pass/playwright.config.ts details-logo.spec.ts`
  passed both local 1080p and 4K checks with mocked catalog data and the Dune logo.
  Reviewed the Details screenshot. Physical TV acceptance remains open.

## Popover content width — 2026-12-15

- [x] Replaced the fixed 22rem width with max-content, retaining viewport bounds.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`,
  `git diff --check` and `git diff --cached --check` passed.
  `npm run build` passed with a chunk size warning.
- [x] `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- --workers=2 details-layout`
  passed both layout tests at 1920px and 900px with larger text.
- [x] `npm run test:browser -- --config artifacts/home-pass/playwright.config.ts season-popup.spec.ts`
  passed the screenshot check. Reviewed the content-sized panel.

## Season popover polish — 2026-12-15

- [x] Flattened action rows, shortened labels, tightened panel spacing and
  width, and separated Undo with a subtle divider. Focus uses one outline.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`,
  `git diff --check` and `git diff --cached --check` passed.
  `npm run build` passed with a chunk size warning.
- [x] `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- --workers=3 details-layout couch-remote show-tracking`
  passed all 14 tests covering placement, focus, dismissal and season history.
- [x] `npm run test:browser -- --config artifacts/home-pass/playwright.config.ts season-popup.spec.ts`
  passed the screenshot check. Reviewed the flat row appearance. Physical TV
  acceptance remains open.

## Season actions popover — 2026-12-15

- [x] Replaced the dialog with a compact panel anchored below the three-dot
  control. Keeps the page visible, closes on outside click, toggle or Escape,
  and restores trigger focus on Escape. Adjusts placement to fit the viewport.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`,
  `git diff --check` and `git diff --cached --check` passed.
  `npm run build` passed with a chunk size warning.
- [x] `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- --workers=3 details-layout couch-remote show-tracking`
  passed all 14 tests after correcting narrow viewport clipping. Verified
  anchoring, dismissal, remote focus, history and Undo at 1920px and 900px
  with larger text.
- [x] `npm run test:browser -- --config artifacts/home-pass/playwright.config.ts season-popup.spec.ts`
  passed. Reviewed the local popover screenshot. Physical TV acceptance
  remains open.

## Details season action popup — 2026-12-15

- [x] Nested the certification badge so its border excludes the metadata separator.
  Moved season history controls into a dialog opened by a three-dot button
  beside the main title actions. The popup identifies the selected season.
- [x] Verified watched history, Undo, unaired episode exclusion, remote navigation,
  Escape dismissal, close button and focus restoration at 1920px and 900px
  with larger text. Reviewed the local popup screenshot.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`,
  `git diff --check` and `git diff --cached --check` passed.
  `npm test` passed 348 tests. `npm run build` passed with a chunk size warning.
- [x] `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- --workers=3 details-layout couch-remote show-tracking catalog-polish`
  passed all 19 relevant browser tests.
- [x] `npm run test:browser -- --config artifacts/home-pass/playwright.config.ts season-popup.spec.ts`
  passed the local screenshot check. Physical TV acceptance remains open.

## Featured title logos — 2026-12-15

- [x] Home displays the featured title's logo in the catalog language, with
  English as a fallback. The accessible heading stays in place and the text
  remains visible until an image loads successfully.
- [x] `npm run test:browser -- --config artifacts/home-pass/playwright.config.ts logo.spec.ts`
  passed both local screenshot checks with a TMDB Dune image and mocked catalog.
  Reviewed 1080p and 4K. Physical TV and live catalog acceptance remain open.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format` and
  `git diff --check` passed. `npm test` passed 348 tests. `npm run build`
  passed with a chunk size warning.
- [x] `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- --workers=5`
  passed 242 tests including language, focus and image failure coverage.
  The dev server stopped during the run. After restarting it,
  `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- --workers=5 --last-failed`
  passed the other 43 tests.

## Home artwork follow-up — 2026-12-15

- [x] Compared the supplied screenshot and the sample records with
  `git show b67ad06:src/styles/features-shell.css`. Only Dune had a saved
  backdrop. The other three samples used the masked poster treatment.
- [x] Restored the unobstructed 75vh spotlight and 24% bottom fade.
  The shelf starts below the artwork. One Down press reveals the focused
  card with its caption and progress at 1080p and 4K.
- [x] Replaced the side mask with full-width artwork. A visible card without
  a saved backdrop or episode still requests a landscape image from the
  catalog. The poster covers the card if the lookup or image fails.
  The lookup leaves saved progress unchanged.
- [x] `npm run test:browser -- --config artifacts/home-pass/playwright.config.ts lazy-art.spec.ts artwork.spec.ts`
  passed two local checks. Reviewed the four-sample screenshots and checked
  that three offscreen episodes shared one request when scrolled into view.
  The Brave window was unavailable for a live recheck (`cgWindowNotFound`).
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`,
  `npm test` (348 passed), `npm run build` (bundle-size warning) and
  `git diff --check` exited 0. An initial lint run caught an incomplete
  query key dependency. The first mocked backdrop response lacked the title
  required by the catalog schema. Both checks passed after correction.
- [x] `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- --workers=5`
  passed all 283 tests, including six Home layout and artwork checks.
  Reviewed `git diff --cached` and ran `git diff --cached --check` (exit 0).

No physical TV or provider sign-off. The broader design work stays in
[backlog item 36](backlog.md#36-cinesphere-visual-overhaul).

## TV Home spotlight and Continue Watching — 2026-12-14

The [2026-12-15 artwork follow-up](#home-artwork-follow-up--2026-12-15)
supersedes the shelf overlap and right-aligned poster treatment below.

- [x] Reviewed Home at `b67ad06` in a dedicated worktree. Initial
  `git status --short` and `git diff` were clean. Compared normal, bright,
  missing, poster-only and long-title fixture captures. The 75vh spotlight
  remains 810px tall at 1080p. In matched captures the first poster starts
  at y=795 instead of y=987. That exposes 285px of the 386px poster before
  scrolling, up from 93px.
- [x] Kept the selected page marked while remote focus moves. Clarified
  Add and Remove and preserved pointer activation when Home is scrolled.
  Resume cards show the title, episode, remaining time and amber progress
  together when available. Portrait art stays intact on the right.
- [x] Reviewed 1080p, 4K, larger text and 1440×1080 with the local capture
  harness. `npm run test:browser -- --config artifacts/home-pass/playwright.config.ts`
  passed one capture test. Screenshots are local to the worktree under
  `artifacts/home-pass/`. A luminance calculation against a white backdrop
  at the right edge of the text column yielded 5.04:1 for metadata and
  7.16:1 for synopsis text. The played and unplayed colors measured 3.84:1.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`,
  `npm test` (348 passed), `npm run build` (bundle-size advisory) and
  `git diff --check` exited 0. `npm run test:browser -- --workers=5`
  passed all 281 cases before the final portrait placement adjustment.
- [x] `npm run test:browser -- --workers=6` passed all 281 cases on the
  final implementation, including four Home regressions for focus, pointer
  activation, progress visibility at both scales and backdrop failure.
  Reviewed `git diff --cached` and ran `git diff --cached --check` (exit 0).

No physical install or provider acceptance. The wider work remains in
[backlog item 36](backlog.md#36-cinesphere-visual-overhaul).

## Completed playback options popup — 2026-12-09

- [x] Replaced the top-right provider shortcut with a popup that shows the
  current provider and offers the alternatives. A switch passes the confirmed
  position through the existing provider handoff. The local source editor
  remains available for direct video URLs.
- [x] Added Auto and manual quality selection for adaptive HLS and DASH.
  A fixed-quality source displays its available quality when the manifest
  declares it. Switching quality uses the active player engine.
- [x] Ran `npm run test:browser -- tests/browser/audio-tracks.spec.ts --workers=1`
  and the five-suite regression command below. Both exited 0 with 3 and 45
  passes respectively. The tests cover manual quality, return to Auto,
  provider exclusion, position handoff and focus restoration.
- [x] Ran `npm run test:browser -- tests/browser/audio-tracks.spec.ts tests/browser/playback-regressions.spec.ts tests/browser/stream-handoff.spec.ts tests/browser/stream-expiry.spec.ts tests/browser/opensubtitles.spec.ts --workers=2`.
  The final run passed all 45 tests. An earlier run exposed a seek confirmation
  gap and a native audio focus assertion that passed on both reruns.
- [x] Ran `npm run check:types`, `npm run lint`, `npm run check:format`,
  `npm test`, `npm run build`, and `git diff --check`. All exited 0.
  Unit tests passed 349 of 349. The web build reported a bundle-size warning.

Physical TV and live provider acceptance remain in
[backlog item 35](backlog.md#35-playback-options-and-source-recovery-acceptance).

## Completed subtitle popup — 2026-12-09

- [x] Replaced the playback subtitle dialog with a popup. Off and built-in
  tracks come first. CineSphere Direct automatically loads OpenSubtitles
  results on open and refreshes them after language or credential changes.
  The credential form opens in its own dialog.
- [x] Resolved the former backlog item 35. The November 25 full check stopped
  after 254 browser passes when a search result did not receive focus, while
  the isolated retry passed. The popup keeps focus where the viewer left it
  as results arrive. The first implementation run exposed a delayed player
  focus change, and the playback route now respects the open focus scope.
- [x] Ran `npm run test:browser -- tests/browser/opensubtitles.spec.ts tests/browser/stream-subtitles.spec.ts tests/browser/subtitle-preferences.spec.ts tests/browser/review-fixes.spec.ts --workers=2`.
  Both verification runs exited 0 with 29 tests passed, including remote
  navigation, automatic lookup and ordering, setup, pending requests, and
  long release names at a 375 px viewport.
- [x] Ran `npm run check:types`, `npm run lint`, `npm run check:format`,
  `npm test`, `npm run build`, and `git diff --check`. All exited 0.
  Unit tests passed 349 of 349. The web build reported a bundle-size warning.

Physical TV and live provider acceptance remain in
[backlog item 24](backlog.md#24-redesigned-subtitle-experience-acceptance).

## Completed TV details episode layout — 2026-12-05

The season actions now have space for the remote focus outline above the
episode cards, including when Undo wraps onto a new row. The wider cards
use high-contrast episode numbers and wrap long titles. Director and cast
credits use a description list that can wrap within the details panel.
Physical TV acceptance remains in [backlog item 7](backlog.md#7-refined-tv-interface-acceptance).

- [x] Reproduced the overlap. `npm run test:browser -- tests/browser/details-layout.spec.ts --workers=1`
  exited 1 with zero clearance at both 1920 px and 900 px. The command
  passed both tests after the initial fix.
- [x] Preserved the first-screen episode layout when season actions are
  absent. The wider browser check initially failed by 0.67 px on a title
  without a backdrop. With the extra spacing scoped to the season actions,
  `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- tests/browser/details-layout.spec.ts tests/browser/details-requests.spec.ts tests/browser/show-tracking.spec.ts tests/browser/ui-refinement.spec.ts --workers=1 --trace on --output=test-results/details-final`
  exited 0 with 25 tests passed. Reviewed browser trace frames at both widths.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`,
  `npm run build`, and `git diff --check` exited 0.
  `npm test` exited 0 with 349 tests passed.
- [x] `npm run test:browser -- --workers=2` exited 0 with 264 tests passed.
  The full suite was in flight during the layout refinement. The focused run
  above verified the final CSS.

## Completed Skip intro dismissal — 2026-12-05

The X beside Skip intro dismisses the current prompt for the playback session
and returns focus to Play/Pause without seeking. A later intro can still show
its own prompt. Physical remote acceptance remains in backlog item 23.

- `npm run test:browser -- tests/browser/skip-intro.spec.ts -g 'the remote can dismiss' --workers=1`
  exited 1 before implementation because the dismiss button was absent.
- `npm run test:browser -- tests/browser/skip-intro.spec.ts --workers=1`
  exited 0 with all 15 tests passing. The new test covers remote navigation,
  focus restoration, unchanged playback position, and dismissal across a rewind.
- `npm test` exited 0 with 349 tests passing.
- `npm run check:types`, `npm run lint`, `npm run check:format`, and
  `npm run build` exited 0. The web build reported the existing large-chunk warning.
- `git diff --check` exited 0.

## Completed seek thumb snapback repair — 2026-11-28

Releasing fast-forward cleared the preview before the video reported the new
position. The timeline now keeps the requested target visible until the video
reports the seek result. An active seek can keep buffering, and an ignored
seek returns the display to the actual clock after 1.5 seconds. Viewing progress
continues to use media time updates. Physical TV acceptance remains in item 27.

- `npm run test:browser -- tests/browser/cleaner-viewing.spec.ts -g 'the seek thumb stays' --workers=1`
  exited 1 before the fix. The video received a request for 186.8 seconds and
  the timeline snapped back to 100 seconds on release.
- `npm test` exited 0 with 349 tests passed before and after the fix.
- `npm run test:browser -- tests/browser/cleaner-viewing.spec.ts tests/browser/playback-regressions.spec.ts --workers=1`
  exited 0 with 30 tests passed, including the new regression. The test
  checks a stale media update, an active seek taking longer than 1.5 seconds,
  completion at the observed time, and an ignored seek.
- `PLAYWRIGHT_REUSE_SERVER=1 npm run test:browser -- tests/browser/skip-intro.spec.ts --workers=1 --output=test-results/skip-intro`
  exited 0 with 14 tests passed.
- `npm run check:types`, `npm run lint`, `npm run check:format`, and
  `npm run build` exited 0. `git diff --check` exited 0.

## Completed build repair — 2026-11-06

Added explicit System imports to DeviceControls.cs and TizenDeviceControls.cs; the Tizen project does not enable implicit imports. Initial TV build reproduced CS0246/CS0103. Verification: `npm run build` exited 0. `TIZEN_CLI=/Users/hammeradam/tizen-studio/tools/ide/bin/tizen SDB_CLI=/Users/hammeradam/tizen-studio/tools/sdb npm run build:tv -- --connect 192.168.1.87:26101 --device QE65S90FATXXH` exited 0: 831 HTTP integration checks and 29 native checks passed, package built with zero warnings/errors, signed, installed and launched. Automated endpoint verified build `aab5b850554c823f`, native tick age 24 ms and app heartbeat age 283 ms. Physical TV acceptance remains pending explicit user sign-off; no physical acceptance check marked passed.

## Completed observed provider progress — 2026-11-07

Implemented the former exact-provider-resume engineering item using actual
seek-bar observations, without requiring undocumented provider events. Native
and browser verification and installed build identity are in the
[implementation record](reviews/2026-11-07-observed-provider-progress.md).
Physical acceptance stays in item 1.

## Completed automated test check — 2026-11-07

User-requested test check: `npm run check` exited 0. Type checking, lint,
formatting, production and phone builds passed; 218 unit tests, 143 browser
tests, 58 Direct-host tests, 870 direct HTTP integration checks and 29 native
policy/bounds checks passed. No failing tests or code repairs were needed.
Physical TV, phone and provider acceptance was not performed or marked passed.

## Completed Continue Watching and following UI repair — 2026-11-07

Fixed resume-dialog spacing/hierarchy and hour formatting, Manage focus and
scroll visibility, and followed-show button/status layout. Removed the
reminder-service setup UI as requested. `npm run check` exited 0: types, lint,
formatting and builds passed; 218 unit tests, 146 browser tests, 58 Direct-host
tests, 870 HTTP integration checks and 29 native checks passed. See the
[repair and verification record](reviews/2026-11-07-continue-watching-ui-repair.md).
Physical acceptance remains pending; no device checks marked passed.

## Completed show icon controls — 2026-11-07

Follow/Unfollow now uses outline/filled heart icons; Reminders uses bell/bell-off
icons. Accessible labels, pressed states and focus/hover labels are retained.
`npm run check:types`, `npm run lint`, `npm run check:format`, `npm test` (218),
`npm run build`, and `npm run test:browser -- --output=/tmp/bigscreen-icons-isolated-results`
(147) all exited 0. `git diff --check` exited 0. See the
[icon refinement record](reviews/2026-11-07-continue-watching-ui-repair.md#icon-refinement--2026-11-07).
No physical acceptance check marked passed.

## Completed show glyph centering and focus retention — 2026-11-07

Removed inherited SVG text-spacing margins from show icon buttons and retained
focus while toggles save using guarded, aria-disabled controls. Glyph center
checks pass at 1080p/4K. `npm run check:types`, `npm run lint`,
`npm run check:format`, `npm test` (218), `npm run build`, and
`npx playwright test tests/browser/show-tracking.spec.ts tests/browser/ui-refinement.spec.ts --output=/tmp/bigscreen-show-focus-final`
(21) all exited 0. `git diff --check` exited 0. See the
[repair record](reviews/2026-11-07-continue-watching-ui-repair.md#glyph-centering-and-toggle-focus--2026-11-07).
No physical acceptance check marked passed.

## Completed show icon alignment correction — 2026-11-07

Moved heart/bell controls into the Play/My List action row, matched button
heights and removed popovers. Episode status stays below. Verified 1080p/4K
with larger text. `npm run check:types`, `npm run lint`, `npm run check:format`,
`npm test` (218), `npm run build`, and
`npm run test:browser -- --output=/tmp/bigscreen-icon-align-final` (148)
all exited 0. `git diff --check` exited 0. See the
[correction record](reviews/2026-11-07-continue-watching-ui-repair.md#same-row-alignment-correction--2026-11-07).
No physical acceptance check marked passed.

## Completed Home spotlight artwork — 2026-11-07

Increased artwork height, narrowed the content column, removed image dimming
and localized the readability gradients. `npm run build`,
`npx prettier --check src/styles/features-shell.css` and `git diff --check`
exited 0. The isolated three-file Playwright run exited 0: 33 tests passed,
including 1080p/4K layout and Home focus navigation. See the
[verification record](reviews/2026-11-07-home-spotlight.md) for the exact browser
command and initial infrastructure failures. Physical TV appearance remains
unsigned; existing design acceptance in item 7 stays open.

Home spotlight follow-up complete: set minimum height to the requested 75vh.
Build, CSS formatting and diff checks exited 0; the focused Playwright command
in the linked spotlight record exited 0 with 4 tests passed at 1080p/4K.
Physical TV acceptance remains pending.

## Completed VidSrc feasibility investigation — 2026-11-07

Found and tested stream extraction and independent HLS playback for one movie.
Browser evidence: 30.03-second sample, 271 decoded frames, successful seek to
20.000213 seconds. See the [record](reviews/2026-11-07-vidsrc-stream-investigation.md).
Production integration remains item 11; this is not TV/provider acceptance.

## Completed VidLink DASH implementation — 2026-11-08

User-authorized implementation is complete. The launch/generation-bound DASH
handoff, bounded in-memory media relay, source expiry/cancellation, codec gate,
SRT-to-WebVTT conversion, progress/resume/Next and VidLink fallback are implemented.
`npm run check` exited 0: 235 unit, 169 browser and 58 Direct-host tests;
956 HTTP integration and 37 native policy checks passed. The final live caption
fix passed 2 focused browser tests; `npm run build:direct` then exited 0 with
956 HTTP checks and zero Tizen target compile warnings/errors.
`git diff --check` exited 0. The live production script captured the MPD and
11 WebVTT languages; the real relay served video/audio init and media fragments
with HTTP 200. See the [implementation record](reviews/2026-11-08-vidlink-native.md)
and [completed plan](superpowers/plans/2026-11-08-vidlink-native.md).
The development package was built but not installed or launched. Physical HEVC
picture/audio, controls, subtitles, quality, seeking, expiry and fallback
acceptance remain in item 14; no device/provider check is marked passed.

## Completed playback source diagnostics — 2026-11-08

The user-authorized implementation is complete. Native-derived provider and
transport, capture/claim/error/release transitions, decoded/presented frame
counters, dimensions and final position are retained in a separate bounded
journal history. Metrics retain their observation timestamp after release.
No source URLs, raw errors, cookies or launch IDs enter the record.
`npm run check` exited 0: 237 unit, 169 browser, 58 Direct-host tests,
972 native HTTP checks and 37 policy checks passed; types/lint/format/builds
passed. `npm run build:direct` exited 0 with zero Tizen compile warnings/errors;
`git diff --check` exited 0. One independent-review finding was fixed and
verified RED→GREEN. See the [completed plan](superpowers/plans/2026-11-08-playback-diagnostics.md)
and [implementation record](reviews/2026-11-08-playback-diagnostics.md).

The development package was built, signed and installed on QE65S90FATXXH as
build `298c3eb216b978b9` with `tizen install`; it was not launched, so the
previous app session stopped. The last pre-install play cannot be attributed:
the installed build at that time (`4bd339c3f86a5717`) predates the new record.
Its journal shows `ProviderOpen` at 21:08:43.759 UTC, `PageLoaded` at
21:08:49.679 and `ReturnToApp` at 21:08:51.313; the newest progress entry is
`movie:1596275` at 0 s of 6162.2 s, updated 21:08:49.788 UTC, with no provider
or transport field. The update was launched and `/tv/build` reported
`298c3eb216b978b9`; live `/tv/diagnostics.current.playback` now reports
`provider: vidlink`, `transport: dash` at stage `CaptureRequested`
(21:23:05.442 and 21:23:29.653 UTC). No `Captured`, `Claimed` or frame stage
was present at inspection, so completed capture/decoded video is still
unproven. Monitored capture/frame verification remains under item 14. No
physical/provider check is marked passed.

## Completed Movy/Vidy investigation — 2026-11-12

Research completed; runtime and installed TV unchanged. Published embed contract,
live movie 1080p/2160p decoding, episode 1080p decoding, Hungarian subtitle fetch,
foreign-origin 403 and current MAP rejection are documented in the
[findings](reviews/2026-11-12-movy-vidy-investigation.md). Commands and browser
observations are recorded there. Documentation-link assertions and
`git diff --check -- docs/backlog.md docs/reviews/2026-11-12-movy-vidy-investigation.md`
exited 0. Product suites were not rerun for this documentation-only change.
The proposed remaining work stays in item 15; physical TV/provider acceptance
remains unverified and requires explicit user sign-off.

## Completed Vidy native integration — 2026-11-12

The approved design and inline plan are implemented. Vidy selection, progress
identity/resume, fresh highest-quality capture, bounded native fMP4 HLS relay,
subtitle claims, app controls and provider-scoped one-shot web fallback are
present. One independent review found source/caption races; each was reproduced
with a failing regression and fixed. Muted production capture/relay probes
independently decoded two 4K samples and sought after provider closure; Dune
supplied 24 valid WebVTT captions including Hungarian. These are desktop
observations, not accepted TV/provider tests.

Final `npm run check` exited 0: types/lint/format/builds, 247 unit, 176 browser,
58 Direct-host tests, 1003 native HTTP and 37 policy/bounds checks passed.
The strengthened five capture regressions also passed separately.
`npm run build:direct` exited 0 with zero Tizen warnings/errors, producing the
default-signed development TPK. `git diff --check` and documentation assertions
passed. See the [full evidence and limitations](reviews/2026-11-12-vidy-native.md).
No TV installation or launch occurred. The initial delivery preserved workspace changes without committing them;
the subsequently authorized main merge is recorded below. The remaining ordered work
is physical acceptance in item 15.

## Completed local Vidy merge — 2026-11-12

At the user's request, committed the Vidy integration and its required provider/
diagnostic prerequisites as `524b9c4`, then fast-forwarded main with
`git merge --ff-only feat/vidy-native` (exit 0). The exact integration tree passed
`npm run check` (exit 0): 247 unit, 176 browser, 58 Direct-host, 1003 native HTTP
and 37 policy checks, plus types/lint/format/builds. Post-merge `npm test` exited
0 with 247 tests passed. `git diff --check` exited 0. All five unrelated
seek-preview/UI files were restored byte-for-byte and remain uncommitted.
No remote is configured; nothing was pushed, installed or launched on TV.
Physical Vidy acceptance remains open in item 15.

## Completed stutter diagnostic instrumentation — 2026-11-13

`observeStreamDiagnostics` now samples waiting/stalled/seeking/seeked immediately
and retains buffering until playback resumes. A network `stalled` event with
healthy buffered playback remains playing. Native validation accepts distinct
Buffering/Seeking stages through the existing bounded, launch-scoped journal.
No URLs or raw errors were added. Regression covers low-ready-state seeks,
waiting persistence, recovery and listener cleanup; native regression covers
acceptance of the new stages. Both regressions failed before implementation.

Verification: `npx vitest run tests/playback-diagnostics.test.ts` exited 0
(3 passed); `npm test` exited 0 (260 passed); `npm run test:native` exited 0
(1009 integration and 37 policy/bounds checks; existing CS8602 warning in
NetworkDeviceControls.cs:93); `npm run check:types`,
`npx eslint src/lib/playbackDiagnostics.ts tests/playback-diagnostics.test.ts --max-warnings 0`,
`npx prettier --check src/lib/playbackDiagnostics.ts tests/playback-diagnostics.test.ts`
and `git diff --check` exited 0. Temporary SDB forwarding was removed.
No installation, playback interruption or physical acceptance occurred.
This closes the instrumentation work only; diagnosis/reproduction stays in #18.

## Completed Vidy native handoff repair — 2026-11-13

TV diagnostics showed Vidy/HlsFmp4 CaptureRejected at generation 10, attempt 4.
A fresh muted production capture of tv:84773:2:5 reproduced native registration
failing with `Unsupported Vidy address`: its manifest is hosted on the existing
moon CDN, but all 613 init/media references use `emptytower.top`. The native
relay now permits that exact observed host in both resource validation and
connection handling. Existing HTTPS, public-IP, path, redirect, byte/concurrency
and expiry bounds remain. No wildcard or arbitrary-host fallback was added.
The capture script's playlist-host rules were unchanged.

Regression tests reproduce fragment-host registration and host-controller
CaptureRejected before the fix; after the fix they verify opaque rewrite,
fragment fetch, return to the app and rejection of deceptive/unknown hosts.

Verification commands and results:

- `npm run test:native`: exit 0; 1014 integration and 37 policy/bounds checks.
  The RED run failed on Unsupported Vidy address as expected. Existing CS8602
  in NetworkDeviceControls.cs:93 remains in the Direct test project.
- `node /tmp/bigscreen-vidy-fixed-production.mjs`: exit 0. Actual production
  capture and C# relay, provider context closed before independent playback;
  muted decode 3840×1600, 53 frames at 2.014 s, seek advanced to 21.004 s,
  seven HTTP 200 responses, no fatal hls.js errors. This is desktop evidence.
- `npx playwright test tests/browser/vidy-capture.spec.ts tests/browser/vidy-handoff.spec.ts`:
  exit 0, 7 passed.
- `npm run build:direct`: exit 0; final Tizen build 0 warnings/0 errors.
- `git diff --check`: exit 0.

Signed with `bigscreen` after preserving the previous signed package under
artifacts/rollback. Signature check and embedded-manifest equality check passed
for build `ed8b54784a66974d`. `node scripts/release.mjs install --signed
<absolute signed package path> --device QE65S90FATXXH` exited 0, reporting
`Tizen application is successfully installed.` Installation closed the running
session; the app was not launched. Temporary SDB forwarding was removed.
Physical Vidy picture/audio, highest quality, sustained playback and controls
acceptance remain in #15 and require explicit user sign-off. No TV playback
check is marked passed by this repair.

## Completed Vidy false startup timeout repair — 2026-11-14

2026-11-14: TV build ed8b54784a66974d handed off Vidy at 3840×1600,
then emitted StartupTimeout exactly 30 seconds after claim at position 28.039 s.
Both exposed frame counters stayed zero. User explicitly confirmed moving
picture and sound before the error. Startup required positive frame
counters, unlike DASH. The watchdog now clears on a playing event with video
dimensions; actual decoded/presented counters remain separate diagnostic
evidence. Merely loading dimensions without playing still times out.
This sign-off confirms picture/sound only, not sustained playback acceptance.


Verification for the startup repair:

- `npx playwright test tests/browser/vidy-startup.spec.ts` before the fix: exit 1,
  real video with zero exposed counters hit the false startup error.
- `npx playwright test tests/browser/vidy-startup.spec.ts tests/browser/vidy-handoff.spec.ts tests/browser/audio-tracks.spec.ts`:
  exit 0, 7 passed. Covers zero-counter real playback surviving the deadline
  even after pausing, metadata without playback still timing out, handoff and
  audio selection. Uses local muted video, not provider media.
- `npm test`: exit 0, 260 passed.
- `npm run check:types`, targeted ESLint with `--max-warnings 0`, targeted
  Prettier check and `git diff --check`: exit 0.
- `npm run build:direct`: exit 0; 1014 native integration checks and final
  Tizen build 0 warnings/0 errors.

Preserved previous signed package and manifest under artifacts/rollback, signed
with bigscreen, verified signature and exact embedded-manifest equality for
build `5cddeb48b24a96c5`. `node scripts/release.mjs install --signed
<absolute signed package path> --device QE65S90FATXXH` exited 0 with successful
installation. App was not launched. User should reopen Vidy and check playback
beyond 30 seconds; this remains part of #15, not marked accepted.

## Completed Vidy host-policy repair — 2026-11-14

2026-11-14: build 5cddeb48b24a96c5 records Vidy CaptureRequested at
23:05:35 UTC and CaptureRejected at 23:05:39 UTC (attempt 2, generation 4).
No app claim or video dimensions were recorded for this attempt. Inspect a
fresh muted capture for movie:687163 and reproduce the native rejection before
changing validation. Distinct from the repaired zero-counter startup timeout.

2026-11-14 scope update: user requested allowing all hosts rather than adding
individual CDNs. Supersedes the per-host patch approach for this item. Accept
HTTPS resources named by the captured Vidy playlist, retain /vd/ path rules,
DNS-to-public-IP validation and pinned connections, redirect revalidation,
opaque registered IDs and existing limits. Capture must likewise accept a fresh
observed playlist from a new CDN. Test unknown CDN names and local-address
blocking before rebuilding/installing. No arbitrary URL proxy endpoint.


Implementation and verification for the host-policy repair:

Fresh muted capture of Project Hail Mary (movie:687163) reproduced registration
rejection: its 1566 init/media references use greenkite.top, unlike the earlier
episode's emptytower.top. The user then requested allowing all hosts. Both
VidyCapture and VidyHlsRelay now accept new HTTPS media hostnames instead of a
fixed CDN list. They remain scoped to observed /vd/ playlists and their
registered resources; no caller can supply an arbitrary URL to the HTTP relay.
Native DNS answers are filtered to supported public IPs and pinned for the
connection; literal local addresses are rejected during registration as well.
Redirects repeat URI and connection checks. Existing expiry, size, concurrency,
no-cookie, authorization and generation/claim rules remain. This supersedes
the per-CDN approach of the 2026-11-13 repair; its historical record is retained.

- `npm run test:native`: new arbitrary-CDN regression failed before the policy
  change; final exit 0, 1025 integration and 37 policy/bounds checks. Tests cover
  new playlist/fragment hosts, redirect to a new host, real localhost DNS
  rejection, private literal/IPv6 rejection, credentials/HTTP/port rejection,
  opaque claims and no arbitrary upstream URL parameter. Existing CS8602
  warning remains in NetworkDeviceControls.cs:93 in the Direct test project.
- `npx playwright test tests/browser/vidy-capture.spec.ts`: new-host capture
  failed before the script fix (5 passed/1 failed). Final combined command
  `npx playwright test tests/browser/vidy-capture.spec.ts tests/browser/vidy-handoff.spec.ts tests/browser/vidy-startup.spec.ts`
  exited 0 with 10 passed.
- `node /tmp/bigscreen-hailmary-fixed-production.mjs` with the final native
  relay: exit 0; fresh actual capture, provider context closed, independent
  muted decode 3832×2152, 53 frames at 2.013 s, seek advanced to 21.004 s,
  seven HTTP 200 responses, no fatal hls.js errors. Captured valid English
  WebVTT (126035 characters). These are desktop observations.
- `npm run build:direct`: exit 0, 1025 integration checks; final Tizen build
  0 warnings and 0 errors.
- `npm run check:types`, targeted ESLint (`--max-warnings 0`), targeted Prettier
  check and `git diff --check`: exit 0.

Preserved the previous signed package/manifest, signed with bigscreen, checked
signature and exact embedded-manifest equality for build `6d851860aaa5be82`.
`node scripts/release.mjs install --signed <absolute signed package path>
--device QE65S90FATXXH` exited 0 with successful installation. App was not
launched. Temporary SDB forwarding was removed. Reopen the movie with Vidy;
physical movie playback/subtitle acceptance remains in #15, pending user sign-off.


2026-11-14 search-ranking verification also found diagnostics work still open:
`npm test` exited 1 (266 passed, one failure: `uses current TV mode to distinguish
a closed provider from web fallback`); `npm run check:types` and `npm run build`
exited 1 with TS2554 in `tests/phone-diagnostics.test.ts:116–117` (three arguments
passed to a function accepting one or two). These diagnostics files were not
changed by the search-ranking task. Resolve within this existing diagnostics item.

## Completed companion diagnostics — 2026-11-14

TV and phone logs, categorized errors, live player details and resolution,
metrics freshness, errors-only filtering and safe JSON export are implemented.
`npm test` passed 267 tests; `npm run test:native` passed 1035 HTTP and 37 policy
checks; combined phone browser run passed 60 tests, with the 2 diagnostics
tests passing again after review fixes. Types, targeted ESLint/Prettier and
`git diff --check` passed. `npm run build:direct` succeeded with final Tizen
0 warnings/0 errors. See [exact commands and evidence](reviews/2026-11-14-companion-diagnostics.md).
The intermediate red test/TS2554 recorded above is resolved. No TV contacted.

## Completed early Skip intro — 2026-11-14

Skip intro is now visible before the intro starts and remains available until
its end. Early activation jumps directly to the validated end. Automatic focus
occurs on intro entry, with manual navigation preserved. Scoped review found
no actionable issues. `npm test` exited 0 (271 passed);
`npx playwright test tests/browser/skip-intro.spec.ts` exited 0 (14 passed).
Types, lint, targeted formatting, build and `git diff --check` exited 0.
[Exact commands and results](superpowers/plans/2026-11-14-early-skip-intro.md).
No TV installation or acceptance occurred; remaining acceptance stays in #23.

### Continue Watching investigation — completed 2026-11-22

Autonomous investigation complete: two controlled browser reproductions show
unconfirmed resume seeks and retry initialization can lose the saved position;
source inspection also found Vidy's timestamp is not parsed by native fallback
resume enforcement. Runtime behavior unchanged. The targeted browser run exited 0
with 24 ordinary passes and 2 documented expected failures; 18 unit tests, types,
scoped lint/format and whitespace checks passed. Exact commands, limits and
recommended fixes are in [the investigation record](reviews/2026-11-22-continue-watching-investigation.md).
New implementation work is #29; physical acceptance remains #26.

## Completed Turborepo integration — 2026-11-22

Implemented the incremental single-package approach: pinned Turbo 2.11.13 with
npm 11.17.0 metadata, cached checks and web/phone bundles with declared inputs
and outputs, ignored local cache, GitHub Actions cache persistence and README
command guidance. Native checks precede the sequential browser suites and always
execute. Packaging, signing, deployment, release manifests and reminder jobs stay
outside caching. Independent review found no actionable issues.

Verification:
- `npm install --save-dev --save-exact turbo@2.11.13`: exit 0; 2 packages added,
  0 audit vulnerabilities; existing TypeScript peer-dependency warnings.
- `npm ls turbo --depth=0`: exit 0, turbo@2.11.13.
- `npm run check -- --dry=json`: exit 0; eight tasks, browser aggregator depends
  on both bundles and uncached native checks; no release/device tasks.
- `npm run check`: exit 0; eight successful tasks, 281 unit tests, 242 browser
  tests, 60 Direct browser tests, 1084 native HTTP and 37 policy/bounds checks.
  Nested TV and phone builds reported cache hits. Existing expected-failure
  resume reproductions were retained; no physical-device check was performed.
- `npx turbo run check:types lint check:format test build:web bundle:phone`:
  subsequent exit 1 as concurrent work under #29 added `resume-seek.test.ts`
  (5 failures, 281 passes). The changed input correctly missed cache. These
  unrelated source/test edits were preserved; this is not a current all-green
  claim for the moving shared checkout.
- `npx turbo run build:web bundle:phone`: exit 0 in the checkout and again in
  a temporary source snapshot used to avoid concurrent edits during cache probes.
- `python3 /tmp/bigscreen-turbo-verify.py` in `/tmp/bigscreen-turbo-stable`:
  exit 0. Verified task ordering, uncached native/browser tasks, release exclusion,
  hits for types and both bundles; source/shared-protocol, public asset,
  tsconfig, finalizer, native contract, `.env*` and `VITE_*` hash invalidation;
  exact restoration of temporary inputs. Removed generated bundle directories
  in the snapshot, ran `npx turbo run build:web bundle:phone --output-logs=hash-only`
  (exit 0, three cache hits), and compared every restored file by SHA-256:
  identical TV output (8 files) and phone output (4 files).
- `npx prettier --check package.json package-lock.json turbo.json
  .github/workflows/quality.yml`: exit 0, all matched files use Prettier style.
  `git diff --check -- package.json package-lock.json turbo.json
  .github/workflows/quality.yml .gitignore README.md docs/backlog.md`: exit 0.
  CI workflow configuration was inspected locally; no hosted Actions run is claimed.

## Codebase quality remediation

Review and planning completed 2026-11-23 against `e167e51`. Implementation
was authorized on 2026-11-23; slice A is complete (native 1091 + 37, Direct 61 passed); B complete (body-stage RED→GREEN; unit 284, Direct 61); C complete (8 unit, 17 browser regressions, Direct 61); D complete (unit 301, native 1100 + 37, Direct 61); E complete (311 unit, recovery browser 1, native 1100 + 37, Direct 62); F/G complete (321 unit, native 1101 + 37, show browser 7); H complete (322 unit, show browser 7, Direct 62; one query/read over 100 samples); I–K implemented; partial independent review findings addressed (full check 327 unit, browser 245, Direct 62; native 1101 + 37; build-only Tizen package succeeded).
Physical pause/wake acceptance remains pending. The [review](reviews/2026-11-23-codebase-review.md) records evidence
and limitations; the [fix plan](superpowers/plans/2026-11-23-code-quality-improvement.md)
contains subordinate implementation steps, not a separate project backlog.
Existing work #29 (resume), #20 (fatal playback overlay), #2 (TV performance),
#10 (reminder deployment) and physical acceptance stays with its existing owner.

Recommended priorities within this item:

- **P1:** distinguish host sleep from phone revocation; retain HTTP deadlines
  through body consumption; cancel stale cast/return preparation.
- **P2:** bound live-stream lifetime/resources; decode phone/Direct responses;
  define recoverable reminder batch conflicts and renew worker leases during
  slow fetches; stabilize episode-history queries; extract native capture, app
  handover and player subtitle orchestration; close check/fixture coverage gaps.
- **P3:** consolidate build-only packaging and source-of-truth documentation;
  consolidate feature CSS ownership with visual regression checks.

Done when the plan's regressions and relevant package scripts pass, structural
changes preserve protocol/storage compatibility, and verification evidence is
recorded per slice. Native/device behavior is not accepted without explicit
physical sign-off. Physical acceptance is tracked in backlog #1.

Review evidence: types/lint/format passed; 281 unit and 1121 native checks
passed; web and phone builds and the clean 60-test Direct suite passed.
The browser suite had one unresolved
subtitle-test failure (241 passed); its clean isolated rerun passed. Full command
results, probe source and validation limits are in the linked review.

2026-11-25 final verification and findings are recorded in the
[implementation plan](superpowers/plans/2026-11-23-code-quality-improvement.md#final-verification-2026-11-25).

The integration with local main preserved its Vidy resume parsing and IndexedDB
retry fix. `CI=true npm run check` exited 0 with eight successful tasks,
349 unit tests, 1,120 native HTTP checks, 37 native policy checks, 255 browser
tests, and 62 Direct tests. `git diff --cached --check` exited 0.

## Direct stream expiry recovery — 2026-11-28

Backlog item 36 is implemented. A local Vidy HLS or VidLink DASH 410 triggers
one automatic recapture for the same title or episode. The replacement player
uses the last confirmed position, including after a reload or near the end of
the title. If the replacement also expires, Try again requests another fresh
stream and Open Vidy or Open VidLink opens the provider player at that position.
An invalid replacement handoff opens the provider directly. If the host
rejects the recovery launch, the launch screen offers the provider player.
Physical acceptance remains under [backlog item 15](backlog.md#15-vidy-tvprovider-acceptance).

### Investigation

Investigation completed 2026-11-28. Direct's Vidy HLS and VidLink DASH relays
expire one hour after registration, including during uninterrupted playback.
Once that deadline passes, the next playlist or segment request to
`127.0.0.1:9376/tv/vidy/…` or `127.0.0.1:9376/tv/stream/…` returns 410 before
contacting the provider. Upstream media HTTP errors are returned as 502 by
these relays. Before this fix, Try again reloaded the expired registration.

See the [Vidy relay](../native/CineSphere.Direct/Host/VidyHlsRelay.cs#L118),
[DASH relay](../native/CineSphere.Direct/Host/DashRelay.cs#L166),
[player retry](../src/features/playback/Player.tsx#L190), and
[provider fallback](../src/App.tsx#L633).

Movy's current HLS player calls hls.js `startLoad()` on fatal network errors
and `recoverMediaError()` on fatal media errors. The network handler reuses
the current source. The separate source lookup tries the next eligible server
if the selected server fails to return a source. On player mount it refetches
sources and disables refetch on window focus. The inspected DASH handler logs
playback errors. Source inspection provides no evidence of fresh source
resolution triggered by a mid-playback 410. A timed idle expiry on Movy and
the failing request from the reported session remain unverified.

See the [Movy HLS player](https://www.movy.sx/_next/static/chunks/2_iieicsoq73a.js),
[Movy source lookup](https://www.movy.sx/_next/static/chunks/11ssjky2t3wpu.js),
and [Movy DASH player](https://www.movy.sx/_next/static/chunks/0bqxvnnmn6ep1.js).

`npm run test:native` initially exited 1 because the worktree had no
local SDK (`spawnSync dotnet ENOENT`).
`DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' npm run test:native`
exited 0 with 1,126 Direct HTTP integration checks and 37 native policy/bounds
checks, including the Vidy test that advances its clock one hour and asserts
410. `curl -fsSL --max-time 25` fetched the public Movy title page, and
`curl -fsSL --max-time 20` fetched the public player and source assets linked
above, all HTTP 200. Backlog diff reviewed. `git diff --check -- docs/backlog.md`
exited 0.

### Implementation evidence

- The first `npm run test:browser -- tests/browser/stream-expiry.spec.ts --workers=1`
  run exited 1 with five reproductions of the missing recapture. The additional
  invalid-handoff and zero-position assertions failed before their fixes.
- The final focused run of the same command exited 0 with six tests covering
  pause/resume, expiry during playback, exact position after handoff, repeated
  expiry and manual retry, rejected launch and provider fallback, invalid
  handoff, and DASH expiry.
- `DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' npm run check`
  exited 0 with all eight tasks successful. Types, lint, formatting, and the
  web and phone builds passed. Verification included 349 unit tests, 261
  browser tests, 62 Direct browser tests, 1,126 native HTTP integration checks,
  and 37 native policy/bounds checks. The build emitted its chunk-size warning.
- `git diff --check` and `git diff --cached --check` exited 0.

Merge verification on 2026-11-28 combined Direct expiry recovery with the
seek-thumb fix. `npm test` passed 349 tests. `npm run check:types`,
`npm run lint`, and `npm run check:format` exited 0.
`npm run test:browser -- tests/browser/stream-expiry.spec.ts tests/browser/cleaner-viewing.spec.ts tests/browser/vidy-resume.spec.ts --workers=3`
passed 29 tests. `git diff --cached --check` exited 0.

## Completed playback source picker — 2026-12-09

CineSphere Direct shows a source picker when provider launch, capture, or native
playback fails. The picker focuses the first alternative that supports native
handoff. Choosing VidSrc, VidLink, or Vidy starts the same title or episode at
the last confirmed position. The user can retry the failed source or return to
details. The TV host returns a launch-bound failure when capture is rejected,
times out, or the provider page fails to load. Physical TV and provider
acceptance remains in [backlog item 35](backlog.md#35-playback-options-and-source-recovery-acceptance).

- `npm ci` exited 0 with dependency warnings and the six existing audit
  findings tracked in the dependency-audit follow-up (now backlog item 34).
- `npm run lint && npm run check:format && npm test` exited 0 with 348 unit
  tests passed. Type checking and the web and phone builds passed during
  package and Direct browser verification.
- `npm run test:browser -- tests/browser/stream-expiry.spec.ts tests/browser/stream-handoff.spec.ts tests/browser/vidy-handoff.spec.ts tests/browser/couch-remote.spec.ts tests/browser/providers.spec.ts --workers=3 --output=test-results/source-picker`
  exited 0 with 25 passing tests. Coverage includes remote selection and
  decoded video from the replacement source, exact resume position, failed
  launches and handoffs, expiry, retry, and returning to details.
- With `DIRECT_DOTNET='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet'`,
  `npm run build:direct` exited 0. It passed 1,129 native HTTP integration
  checks and 37 native policy/bounds checks, then built the development Tizen
  package without contacting a TV.
- With `DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet'`,
  `npm run test:direct` exited 0 with all 62 browser tests passed.
- With the same `DOTNET_BIN`, `npm run check` exited 1 after 272 browser
  passes. The nonzero resume assertion was moved below the zero-position
  DASH case and the focused retry passed. The two subtitle popup failures
  were reproduced on
  `0c8ba76` with
  `npm run test:browser -- tests/browser/skip-intro.spec.ts --grep 'credits defer focus|Skip intro takes focus after a subtitle menu closes' --workers=2`
  (exit 1, two failures). See the [subsequent focus-test repair](#tv-player-and-search-improvements--2026-12-09).
- `git diff --check` and `git diff --cached --check` exited 0.

## TV player and search improvements — 2026-12-09

- The Subtitles popup adjusts the active OpenSubtitles download in 0.5-second
  steps up to 10 seconds either way. Reset restores the original cues. The
  adjustment belongs to the loaded track and resets when a track is loaded.
- Playback options show the resolution reported by the video element, alongside
  Auto or the requested quality for adaptive streams. The popup stays open
  during selection so the viewer can see when the displayed resolution changes.
- Direct carries failed provider choices through reloads during recovery of the
  same title or episode. The picker focuses an untried source when available and
  keeps tried sources selectable.
- The native player opens a remote-friendly list of the current season's
  available episodes, focused on the one playing. Back returns to the player
  without seeking. Selecting an episode uses the current provider and the
  standard playback and resume flow.
- TV Search keeps the five most recent submitted or opened searches on the
  device. The remote can rerun a query or clear the history.
- The credits and Skip intro browser tests now check the Subtitles popup and its
  focus behavior, covering the regressions previously tracked in backlog item 37.

Verification started from a clean worktree at `9f51d7e`
(`git status --short --branch`). Live TV and provider acceptance requires
explicit sign-off.

- `npm ci` exited 0 with dependency warnings and the six audit findings already
  tracked in backlog item 35.
- `npm run check:types` exited 0.
- `npm run lint && npm run check:format && npm test` exited 0 with lint and
  formatting clean and 348 unit tests passed.
- `npm run test:browser -- --grep 'OpenSubtitles works with no provider|player episode picker|recent searches persist|Direct stream expiry recovery \(capture-failed\)|credits defer focus|Skip intro takes focus|audio track' --workers=3`
  exited 0 with six browser tests passed.
- `DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' npm run check`
  exited 0 with all eight tasks successful. Type checking, lint, formatting,
  and web and phone builds passed. Verification included 348 unit tests,
  277 TV browser tests, 62 Direct browser tests, 1,129 native HTTP integration
  checks, and 37 native policy/bounds checks. The web build reported a chunk
  size warning.
- `git diff --check` and `git diff --cached --check` exited 0.

## Home and Details crossfade — 2026-12-16

Completed the cinematic page-transition item under backlog #37 on base
`346a8e4`, in the dedicated `t3/cinematic-page-crossfade` worktree.

Home → Details and Details → Home use a restrained 180ms opacity crossfade
when the same-document View Transition API is available. The main page is the
only named snapshot; the header remains live and stationary. Group geometry
animation is disabled, so there is no slide, translation or page zoom. The
browser owns the snapshots; only one React page and one set of interactive
controls exist. No enter animation was added to other pages.

Navigation uses the browser's capture/update lifecycle with no timer, animation
completion wait or data-fetch delay. React commits synchronously inside its
update callback. Before every subsequent navigation action, any pending update
is drained exactly once and the old transition is skipped, so a same-task Back
sees the updated history and cannot later resurrect Details. Existing
`useRouteFocus` restoration stays authoritative; remembered scroll is also
applied before the new snapshot is captured. Playback, setup, onboarding and
phone surfaces are outside this enhancement. Entering playback, reducing app
motion, or disconnecting the catalog finishes any active transition.

App Reduce motion and operating-system `prefers-reduced-motion` bypass the API.
Unsupported older Tizen engines, or a synchronously failed API call, retain the
existing immediate navigation path. There is deliberately no JavaScript DOM
clone fallback with stale controls or extra TV texture/animation cost. Capture
rejections are consumed without preventing the route update. OS reduced-motion
CSS also disables an already-running fade when the preference changes.

API behavior was checked against the official
[Chrome same-document transition guide](https://developer.chrome.com/docs/web-platform/view-transitions/same-document)
and the [MDN startViewTransition](https://developer.mozilla.org/en-US/docs/Web/API/Document/startViewTransition)
and [skipTransition](https://developer.mozilla.org/en-US/docs/Web/API/ViewTransition/skipTransition)
references on 2026-12-16.

Verification:

- `npm ci`: exit 0. Installed this checkout's dependencies; existing peer and
  audit warnings were reported. The initial `npm run check:types` attempt before
  installation exited 127 (`tsc` unavailable); the installed rerun passed.
- `npm run check:types`: exit 0.
- `npm run lint`: exit 0.
- `npm run check:format`: exit 0, all matched files formatted.
- `npm test`: exit 0, 62 files / 351 tests passed.
- `npm run build`: exit 0, type check and web build successful; existing large
  bundle warning reported.
- `npm run test:browser -- --config .local/playwright.crossfade.config.ts page-transition.spec.ts home-spotlight.spec.ts details-layout.spec.ts focus-scope.spec.ts remember-place.spec.ts title-logo.spec.ts catalog-skeleton.spec.ts continue-watching.spec.ts scroll-navigation.spec.ts`:
  exit 0, all 58 tests passed. Explicit spec filenames avoid unrelated broad
  filters. The ignored local config starts only this checkout's dev server at
  port 5186, uses two workers and 1920×1080 by default; tests also exercise
  3840×2160. The main checkout's port 5173 server was left untouched.
- `npm run test:browser -- --config .local/playwright.crossfade.config.ts page-transition.spec.ts`:
  final rerun after waiting for reverse-fade completion before restored captures,
  exit 0, all 9 tests passed. The first development run had 6 passes / 3 failures
  from a mistaken settings label and a test loop querying Home before its pending
  return committed; both harness issues were corrected before the 58-test run.
- The 9 new tests exercise real native opacity animation, absence of animated
  transforms, stable header bounds, one mounted page, exact vertical/horizontal
  scroll and card focus restoration at 1080p/4K with normal/large text, Back during
  a paused fade, same-task open/Back repeated four times, OS/app reduced motion,
  unavailable API, and a throwing API.
- `git diff --check` and `git diff --cached --check`: exit 0.

Twelve local PNG captures are in `artifacts/crossfade/`, intentionally ignored:
`{1080p,2160p}-{normal,large}-{home,midpoint,restored}.png`. Midpoint captures
pause the real browser fade at 90ms. All four midpoint variants were inspected
with the image viewer: a sharp stationary header above the expected overlapping
page bitmaps, without translation or zoom. Restored captures wait for the return
transition to finish. Artwork availability varies between cold and warm captures;
no layout or image-loading behavior was changed.

No physical TV, native package, provider, phone, deployment, push, PR or merge
check is claimed. Older-Tizen fallback was simulated by removing the API in
Chromium, not run on hardware. The previously documented loaded Details
first-screen assertion in `ui-refinement.spec.ts:229` remains outside this change;
that spec was not rerun and its follow-up stays open under #37. Personalized
shelves and redesigned search remain on the original UI list. Physical acceptance
remains part of the wider visual overhaul.

## Search discovery and remote navigation — 2026-12-16

Completed the approved Search portion of the visual overhaul on base `819cbb1`.
Before typing, Search shows saved recent queries only when present and up to six
selectable titles from the existing cached Home movie trending feed. The compact
recent group retains its clear action. The trending titles occupy one horizontally
scrollable row, showing four cards beside the keyboard and six after Done; titles
and metadata remain below the posters. The existing shared Card retains logo
prefetch, accessibility descriptions, saved badges and zoom-only artwork focus.

Typed searches retain the existing debounce, editing, accents, skeletons, error
messages/retry and four-column results. Done retains the existing six-column
expansion and first-card focus when available. If Done is pressed during loading,
focus stays in the field after the response arrives; Down enters the first card.
This deliberately preserves the existing skeleton test contract and avoids a late
response moving focus. Recalling a recent query retains its existing automatic
first-result focus once that recalled search completes.

Right from a keyboard edge enters the first recent query, first available card,
or search retry. Left from the first card/first result column returns to the last
keyboard control used on that mounted Search screen. Up from the first row goes
to recents or the input; Down from recents enters the first card. Keyboard Right
stays on its edge while there is no selectable destination (loading, empty or
failed discovery). Trending uses an independent query observer with no mount
refetch/retry, and failure leaves ordinary search available with a brief explanation.
It reuses `homeQuery` and its cache instead of introducing a catalog endpoint;
therefore a failed Home feed (including its TV feed) can make discovery unavailable.
The results area scrolls independently when needed, including large text/long
recent lists. Trending uses the existing shelf scroll-memory mechanism, preserving
horizontal and vertical offsets and the exact selected card on Details return.

Verification in this dedicated worktree:

- `npm ci`: exit 0; existing peer/audit/install-script warnings reported.
- `npm run check:types`: exit 0.
- `npm run lint`: exit 0.
- `npm run check:format`: exit 0, all matched files formatted. An initial run
  caught formatting in the new spec; formatted before the final rerun.
- `npm test`: exit 0, 62 files / 351 tests passed.
- `npm run build`: exit 0, two successful tasks (type check and web build);
  existing bundle-size warning reported.
- `npm run test:browser -- --config .local/playwright.search.config.ts search-discovery.spec.ts catalog-polish.spec.ts ui-refinement.spec.ts remember-place.spec.ts browse.spec.ts focus-scope.spec.ts external-focus.spec.ts title-logo.spec.ts catalog-skeleton.spec.ts scroll-navigation.spec.ts`:
  exit 1, **69 passed / 1 failed**. All eight new Search checks passed, covering
  blank discovery with/without recents, trending failure, keyboard/card round trips,
  loading focus, remote retry, Done expansion, captions and exact Details-return
  focus/scroll at 1920×1080/3840×2160 with normal/large text. All existing Search,
  skeleton, restoration, browse, focus, title-logo and scroll-navigation checks
  passed. The sole failure is the existing `ui-refinement.spec.ts:229` Details
  first-screen assertion: 1201.734375px > 1080px, unchanged from the baseline
  documented under backlog #36. No Details layout change was made.
- `npm run test:browser -- --config .local/playwright.search.config.ts app.spec.ts --grep 'on-screen keyboard searches'`:
  exit 0, 1 passed (keyboard editing and Back hierarchy).
- The ignored worktree-local Playwright config starts only this checkout's Vite
  server on port **5197** with two workers. Port 5173 was untouched. The initial
  `npm run test:browser -- --config .local/playwright.search.config.ts search-discovery.spec.ts`
  attempt exited 1 because port 5187 was already occupied; left it untouched and
  changed the local config to 5197. The first actual run of that same command
  passed 6/7; the retry test queried a title absent from the fixture, corrected to
  Batman. A development run with the full command above plus `app.spec.ts` exited
  1 with 78 passed / 6 failed: the known Details failure, a hardcoded production
  screenshot URL at unavailable port 4173, and four loading-focus assertions from
  the then-in-progress asynchronous-focus approach. That approach was removed
  and the final stable rerun above passed all Search/skeleton checks. The
  unrelated hardcoded production screenshot test was excluded from the final
  selection; it requires the default production preview server and was not claimed
  passed using this isolated dev-server config.
- `git diff --check` and `git diff --cached --check`: exit 0.

Twelve local PNG captures are intentionally ignored in
`artifacts/search-discovery/`: `{1080,2160}-{normal,large}-{discovery,results-open,results-expanded}.png`.
Reviewed the four discovery variants and the typed/expanded result layouts with
the supported local image viewer: stationary header and captions, legible controls,
poster artwork and six-column expansion. Initial cold captures included artwork
still loading; later captures show the real fixture posters. Keyboard and results
scroll independently; moving focus down into a full-height poster row can scroll
part of the recent group above the viewport, and Up reveals it again.

The personalized shelves, existing Home/Details behavior and header were left
unchanged. No push, PR, merge, deployment, provider or physical-device acceptance
is claimed. Physical acceptance remains part of the wider visual overhaul; the
existing loaded Details viewport follow-up remains open in backlog #36.

## Card cover prefetch — 2026-12-16

- [x] Preload the Details cover on card pointer hover and focus alongside the
  existing title-logo prefetch. Use the same `w1280` backdrop URL as Details,
  or the `w500` poster when no backdrop exists. Runs without requiring a live
  catalog client or an extra metadata request. Reuse in-flight/recent image
  objects; release failed entries so later interactions can retry.
- [x] Verify hover/focus triggers and repeat interactions without opening
  Details or requesting its metadata; retain existing logo checks.
  `npm run test:browser -- --config .local/playwright.cover.config.ts cover-prefetch.spec.ts title-logo.spec.ts`
  exited 0: all 4 tests passed. The ignored local config uses this worktree's
  Vite server on port 5207; other servers were untouched.
- [x] `npm run check:types`, `npm run lint`, and `npm run check:format`
  each exited 0; all matched source files passed formatting.
- [x] Reviewed the final diff; `git diff --check` and
  `git diff --cached --check` exited 0 before commit.

No deployment or physical TV acceptance is claimed.

## Original backdrop resolution — 2026-12-16

- [x] Use TMDB `original` backdrops for the Home spotlight, Details,
  card cover prefetch and provider context artwork. Prefetch and rendering
  share the exact URL; poster thumbnails and artwork color sampling keep
  their existing sizes.
- [x] Update image failure mocks and assert that Home and Details render the
  same original URL. Verify hover/focus prefetch, fallback, shared motion,
  reduced motion and focus/scroll restoration at 1080p and 2160p.
  `npm run test:browser -- --config .local/playwright.cover.config.ts cover-prefetch.spec.ts title-logo.spec.ts home-spotlight.spec.ts shared-page-transition.spec.ts page-transition.spec.ts`
  exited 0: **33 passed**. The ignored worktree-local config starts only
  this checkout's Vite server on port 5207.
- [x] `npm test -- tests/phone-handover.test.ts` exited 0: **13 passed**.
- [x] `npm run check:types`, `npm run lint`, and `npm run check:format`
  each exited 0.
- [x] Reviewed the diff; `git diff --check` and `git diff --cached --check`
  exited 0 before commit.

Original dimensions and download sizes depend on the selected asset. No
physical TV performance acceptance or deployment is claimed.

## Settled-card Details, tint and logo prefetch — 2026-12-16

- [x] Fetch Details after 400ms of card hover/focus. Cancel the timer when
  neither interaction remains, on unmount, or when the title/client changes.
  Share the existing Details query/cache so opening during or after prefetch
  reuses its request/result. Use silent catalog requests for speculative work;
  failures do not raise a global recovery banner and opening can retry.
- [x] Reuse Details' logo metadata and seed the logo query, including absent
  logos, instead of issuing a separate logo lookup for each focused card.
  Known logos and cover images still warm immediately. Resolved Details also
  warm updated cover/logo paths.
- [x] Share artwork-color sampling between card prefetch and the Home/Details
  hook, deduplicating in-flight sampling and retaining the existing 40-color
  cache. Warm the tint immediately from the card and again from Details when
  its artwork differs; completed samples are available on the first render.
- [x] Deduplicate pending logo image objects until load/error, preserving the
  existing loaded/failed state and text fallback.
- [x] `npm run check:types`, `npm run lint`, `npm run check:format`: exit 0.
- [x] `npm test`: exit 0, **64 files / 362 tests passed**, including a new
  pending-logo deduplication and success/failure regression check.
- [x] `npm run test:browser -- --config .local/playwright.cover.config.ts card-details-prefetch.spec.ts cover-prefetch.spec.ts title-logo.spec.ts artwork-color.spec.ts details-requests.spec.ts home-spotlight.spec.ts shared-page-transition.spec.ts page-transition.spec.ts`:
  exit 0, **43 passed**. Covers dwell timing for hover/focus, cancellation,
  cached and in-flight Details reuse, logo lookup avoidance, tint reuse, silent
  failure/retry, and existing artwork/navigation behavior at 1080p/2160p.
- [x] `npm run test:browser -- --config .local/playwright.cover.config.ts card-details-prefetch.spec.ts --repeat-each=3`:
  exit 0, **15 passed**. A preceding development run of the five new tests
  passed 4/5: hover raced Home's initial focus restoration and lost its hover
  when the page scrolled. The test now waits for initial hero focus before
  hovering. The repeated run and final 43-test run above passed.
- [x] Reviewed the final and staged diffs; `git diff --check` and
  `git diff --cached --check`: exit 0 before commit.

The ignored local Playwright config starts only this checkout's Vite server on
port 5207. No deployment, push, merge or physical TV acceptance is claimed.

### Prefetch integration verification — 2026-12-16

User authorized merging the prefetch branch into `main`. Main remained at
`93fff14`, the tested branch's base, so integration can fast-forward without
combining application changes from another branch. All three prefetch commits
(`ec286e4`, `4c5afd9`, `c2c98dc`) are included.

- [x] `git diff --check main...feat/cover-prefetch`: exit 0.
- [x] `npm run build`: exit 0, two successful tasks (`check:types` and
  `build:web`); Vite reported the existing large-chunk warning.
- [x] Reviewed status and the integration diff. `git diff --check` and
  `git diff --cached --check`: exit 0 before committing this evidence.

The 362 unit tests and 43 browser checks recorded above apply to this same
application tree. This entry adds documentation only. No deployment or push
was requested.


## Static header logo — 2026-12-17

- [x] Removed the redundant Home button around the header brand. The logo is
  static, cannot receive keyboard/remote focus, and retains its left alignment.
  The existing Home navigation button remains the Home action.
- [x] Updated the existing header checks to verify visible, nonfocusable branding
  at 1080p and 4K while checking the remaining controls' focus rings.
- [x] `npm run check:types`: exit 0.
- [x] `npm run lint`: exit 0.
- [x] `npm run check:format`: exit 0; all matched files use Prettier style.
- [x] `npm run test:browser -- ui-refinement.spec.ts --grep 'header'`:
  exit 0, 4 passed. Playwright also built the web app through its configured
  server startup.
- [x] Reviewed the final and staged diffs; `git diff --check` and
  `git diff --cached --check`: exit 0 before commit.

No physical TV acceptance or deployment is claimed.

## GitHub Releases automation

Stable version tags matching package.json publish web and phone ZIPs, SHA-256
checksums, and generated notes. Manual runs build the same artifacts for review.
Signed TV packaging uses the local signing profile.

- `npm ci`, `actionlint .github/workflows/release.yml`, and
  `npx prettier --check .github/workflows/release.yml` exited 0.
- `npm test` passed 379 tests. `npm run build` and `npm run build:phone`
  both exited 0.
- Local ZIP integrity and checksum verification passed for both bundles.
- `git diff --check` and `git diff --cached --check` exited 0.

## Tizen development packages on GitHub Releases

Attached the development TPK built from the clean `v0.1.0` tag and updated the
release notes and checksums. Future builds provision Samsung workload 9.0.104
and attach the TPK alongside the browser bundles. The development package
requires a Samsung signing profile for the target TV.

- `npm ci` and `npm run build:direct` with `DIRECT_DOTNET` set to the
  workspace .NET 6 SDK exited 0 at the tag. The build passed 1,147 native HTTP
  checks and 37 policy/bounds checks.
- `unzip -tq` passed, and the embedded build manifest matched the clean tag.
  `shasum -a 256 -c SHA256SUMS.txt` verified all three assets before upload.
- `actionlint .github/workflows/release.yml`, Prettier `--check` on the
  workflow, `git diff --check`, and `git diff --cached --check` exited 0.
- The first hosted run failed during workload installation with a manifest
  access error in the shared SDK. The workflow now installs .NET into the
  runner's temporary directory and grants the runner write access to the
  extracted manifest files. Workflow lint and staged whitespace checks passed.

## Turbo ignored-directory cache inputs — 2026-12-21

Turbo's explicit `lint` and `check:format` inputs matched gitignored local
directories and nested dependencies, so `.worktrees`, `artifacts` and nested
`node_modules` changes could invalidate cached checks. Added the missing
exclusions and a `check:turbo` regression probe for those ignored paths.

Verification:
- Before: `npx turbo run check:types lint check:format test build:web bundle:phone check:browsers --dry=json`
  reported 9,217 `lint` inputs (8,726 under `.worktrees`, 39 under `artifacts`
  and 121 under `experiments/**/node_modules`) and 355 `check:format` inputs
  (including `.worktrees` and `node_modules` config files).
- After the same dry run: 331 `lint` inputs (the 329 files ESLint lints plus
  root `package.json`/`turbo.json`) and 351 `check:format` inputs, with no
  `.worktrees`, `artifacts` or `node_modules` paths.
- `npm run check:turbo`: exit 0, 26 checks passed.
- `npx turbo run check:types lint check:format test build:web bundle:phone --summarize`:
  exit 0, six successful tasks, 379 unit tests passed.
- `npm run check:turbo -- --warm`: exit 0, all six cacheable tasks warm.
- `npx prettier --check turbo.json scripts/check-turbo.mjs` and
  `git diff --check`: exit 0.
