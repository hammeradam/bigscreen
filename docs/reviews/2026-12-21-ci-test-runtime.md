# CI test runtime profile — 2026-12-21

The development browser suite is the critical path. Its slower local shard
took 3m 44s. On GitHub, the suite took 5m 05s of a successful 6m 05s workflow,
and the last integration job finished 2m 06s before the last browser job. The
largest repeatable improvement in this profile came from serving compatible
tests from the built web bundle. A simulated clock also sped up the single
slowest test. [GitHub Quality run](https://github.com/hammeradam/bigscreen/actions/runs/50877581337)

## What ran

Commit `b968012` on macOS arm64 with 12 logical CPUs and 32 GB RAM, Node
26.5.0, npm 11.17.0, Playwright 1.64.1 with Chromium headless, and .NET 6.0.428.
Both browser shard pairs ran concurrently, with separate server ports and
output directories. The development suite used two workers per shard and
Direct used one. Other profiling commands overlapped portions of the full
run, so the numbers describe this Mac under load. Use the hosted run to
judge the actual CI critical path.

| Local command or suite | Wall time | Result |
| --- | ---: | --- |
| Development browser shard 1 | 3m 37s | 183 passed |
| Development browser shard 2 | 3m 44s | 183 passed |
| Native checks, concurrent / isolated | 1m 07.5s / 17.6s | 1,147 HTTP and 37 policy/bounds checks passed in both runs |
| Direct browser shard 1 | 52.3s | 31 passed |
| Direct browser shard 2 | 1m 02.9s | 31 passed |
| Cacheable checks and bundles, empty Turbo cache | 28.9s | 6 tasks passed, including 379 unit tests |
| Cacheable checks and bundles, warm Turbo cache | 1.3s | 6 cache hits |
| Production browser smoke test | 11.3s | 1 passed |

Across all 366 development browser tests, the median case took 2.06s and the
90th percentile took 3.90s. The cases occupied 842 worker-seconds in total.
Worker-seconds sum the time consumed by each test and can overlap in wall time.

| Development spec | Cases | Worker-seconds | Main work |
| --- | ---: | ---: | --- |
| [app.spec.ts](../../tests/browser/app.spec.ts) | 13 | 59.0 | Home, navigation, reload, playback and persistence |
| [playback-regressions.spec.ts](../../tests/browser/playback-regressions.spec.ts) | 15 | 55.2 | Provider launch, recovery and return flows |
| [vidy-resume.spec.ts](../../tests/browser/vidy-resume.spec.ts) | 13 | 54.3 | Real HLS startup, resume, seek and retry |
| [skip-intro.spec.ts](../../tests/browser/skip-intro.spec.ts) | 16 | 40.1 | Player setup, markers and focus |
| [cleaner-viewing.spec.ts](../../tests/browser/cleaner-viewing.spec.ts) | 15 | 35.8 | Playback startup, controls and held seeking |
| [opensubtitles.spec.ts](../../tests/browser/opensubtitles.spec.ts) | 16 | 30.5 | Player setup, subtitle requests and restoration |

These six files account for 275 worker-seconds, about 33% of the development
suite. The Direct sharding already keeps its expensive phone pairing and
playback tests off the hosted critical path. The most expensive Direct tests
were native playback and mute (6.53s), two-phone pairing (6.00s), and LAN
pairing and remote navigation (5.68s).

## Where the time went

**Repeated app loads.** The save-and-reload trace opened three documents and
made 541 requests to the local development server, including 471 for `/src/`
modules. Its three navigation and reload calls took 3.92s. The same test
against the built bundle made 10 requests to the local server across three
documents, including three requests for the app JavaScript. Playwright's
shared fixture installs routes to isolate catalog and artwork requests, and
Playwright disables the browser HTTP cache when routing is enabled. Reusing the
Vite server and its transform cache still leaves the browser requesting the
module graph on every full navigation. [Browser fixture](../../tests/browser/fixtures.ts)

**Deliberate timer waits.** Blocked Vidy resume was the slowest individual
case at 13.19s in the full profile. Its trace spent 10.11s waiting for the
error after the real 10s resume deadline. A scratch prototype installed the
Playwright clock before navigation, waited for the mocked video to report a
dropped seek, then advanced 10.25s. It kept the saved-position and Retry
assertions. Three runs per variant passed and the median fell from 12.95s to
3.71s, a 9.24s reduction for one case. [Resume test](../../tests/browser/vidy-resume.spec.ts) · [Resume deadline](../../src/features/playback/resumeSeek.ts)

The server-quality capture test spent 6.05s polling for a capture message
while the mocked unavailable server was being probed. Its trace contained
15 fixture requests and no Vite module requests. In the credits navigation
trace, one `toBeHidden` assertion took 3.35s. That test already advances
several timers, so the next step is to identify which transition the assertion
is waiting for. [Capture test](../../tests/browser/stream-capture-script.spec.ts) · [Credits test](../../tests/browser/skip-intro.spec.ts)

## What to change next

1. **Serve compatible UI specs from the shared CI bundle.** The same 36
   unmodified cases from `app.spec.ts`, `ui-refinement.spec.ts`, and
   `search-discovery.spec.ts` passed against Vite dev and Vite preview with
   two workers in each run. The first pair took **44.0s on dev and 28.6s on
   the bundle**, 35% less wall time. This sample overlapped the full profile.
   The sequential repeat after the full profile, with the bundle run first,
   took **30.3s on dev and 17.9s on the bundle**, 41% less wall time. All
   36 cases passed in both modes in both rounds.
   At least 23 of the 55 development spec files contain `/src/` references or
   check a development-only render counter. Keep those cases on the dev
   server until their fixtures and assertions work with the bundle. Keep the
   dedicated production CSP smoke test. Measure the actual critical path
   after moving a group because bundle-backed jobs must wait for the build.
2. **Advance timers in targeted deadline tests.** Start with the measured
   Vidy resume case. For provider probing and credits, use a trace to isolate
   clock-driven waits from browser media and application behavior. Keep the
   real-media and recovery assertions when changing how time advances.
3. **Trial a third browser shard if turnaround still matters more than
   runner usage.** The current shards accumulated 415s and 428s of worker time,
   so rebalancing two shards has little headroom. Using Playwright's actual
   test listings for three and four shards and the observed per-test costs,
   the longest shard projects to 151s with three shards or 117s with four,
   compared with 214s for two. These figures divide the largest shard's
   worker-seconds by two. They exclude queueing, browser setup, and worker
   scheduling, so validate the result on GitHub and compare runner minutes.

## Reproduce the measurements

Use the two values of `n` in the commands below, set `CI=true`, and assign
each process a distinct `PLAYWRIGHT_JSON_OUTPUT_FILE` for the JSON report.
The development ports were 15173 and 25173, the Direct ports were 19376 and
29376, and the production port was 14173. Set `DOTNET_BIN` to the .NET 6 SDK
for the Direct and native checks.

```sh
/usr/bin/time -p npm run test:browser -- --fully-parallel --workers=2 --shard=n/2 --reporter=list,json --output=test-results/ci-profile-browser-n
/usr/bin/time -p npm run test:direct:run -- --fully-parallel --shard=n/2 --reporter=list,json --output=test-results/ci-profile-direct-n
/usr/bin/time -p npm run test:production:run -- --reporter=list,json --output=test-results/ci-profile-production
/usr/bin/time -p npm run test:native
/usr/bin/time -p npm run check:cached -- --summarize --cache-dir=/path/to/empty/profile-cache
```

Run the last command twice against the same directory for cold and warm
measurements. The four targeted traces used `--workers=1 --trace=on`, selecting
the app save-and-reload, blocked Vidy seek, server-quality capture, and credits
navigation cases. For the bundle comparison, inherit `playwright.config.ts`
and change only the web server command from `npm run dev` to `npm run preview`
for the built variant. Run the same three files with
`--fully-parallel --workers=2 --trace=off` against each variant. Build the web
bundle before both timed runs.

The full shard runs, the targeted trace run, all six clock comparisons, and
all four bundle comparisons exited 0. The proposed changes were evaluated
with scratch Playwright configurations and test copies.
