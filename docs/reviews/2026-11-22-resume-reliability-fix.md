# Continue Watching repairs — 2026-11-22

Implemented all three issues from the [investigation](2026-11-22-continue-watching-investigation.md).
No TV installation or physical/provider acceptance was performed.

## Result

- Each playback attempt keeps its intended position independently of query updates.
  Startup samples cannot persist until the observed position confirms the seek.
  Ignored/thrown seeks retry at most every 500 ms; after 10 seconds an error offers
  Try again, pauses playback and preserves the saved progress. A fresh assignment
  is only confirmed by a later media event/timer, not a synchronous setter echo.
- Retry closes the save gate before the stream reloads. It uses the latest
  confirmed sample, including after Start over and in the final seconds; first
  launch watched/restart policy is not reapplied to a retry. Repeated metadata
  does not rewind playback. Disposal cancels pending confirmation work.
- Native provider fallback reads `progress` for www.vidy.st, and retains `startAt`
  for VidSrc/VidLink. Zero is preserved, invalid or >86400-second values ignored.
  Existing bounded native enforcement remains: after ten unsuccessful seeks it
  can accept an off-target reading. This repair does not promise indefinite
  recovery from a provider that cannot seek.

## Integration on improve/app-reliability — 2026-11-23

Adapted the reviewed fix from `dd42ef658ed24988dd1c7e638ee76273102a4f23`
to parent base `63160f480b0553b3743f34dd6699627f2bb469b2`. The player retains
the parent's audio, subtitle, and media-key behavior. Retry resets the resume
gate before invoking the parent's `stream.retry()`. Native parsing leaves
provider-context activation and cover artwork handling in place.

The expanded browser suite uses its own video-only HLS fixture. Before applying
the runtime fix, its ordinary ignored-seek and retry cases failed on the parent
base with positions below 8 seconds. The updated native fixture also failed
before the parsing fix because Vidy accepted startup progress before seeking.

All integration checks below exited 0:

- `npm test` passed 306 tests across 55 files.
- `npm run test:browser -- --config .resume-playwright.config.ts tests/browser/vidy-resume.spec.ts tests/browser/playback-regressions.spec.ts tests/browser/continue-watching.spec.ts tests/browser/vidy-startup.spec.ts tests/browser/vidy-handoff.spec.ts tests/browser/stream-subtitles.spec.ts tests/browser/cleaner-viewing.spec.ts tests/browser/audio-tracks.spec.ts --output /tmp/cinesphere-resume-parent-browser`
  passed 54 tests, including all eight ordinary Vidy resume regressions. The
  temporary configuration extended the normal Playwright config, disabled
  Chromium background networking, and sent non-loopback browser traffic to
  `http://127.0.0.1:9`. Vite logged unhandled Event messages during the test run.
- `npm run test:native` passed 1097 Direct HTTP integration checks and 37
  policy/bounds checks. The SDK was supplied through
  `DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet'`
  with telemetry disabled and local-only `RestoreSources="$PWD/node_modules"`.
  The existing CS8602 warning in `NetworkDeviceControls.cs` appeared.
- `npm run check:types`, `npm run lint`, and `npm run check:format` passed.
- `npm run build` completed both Turbo tasks, with the existing chunk-size
  advisory.
- `git diff --check` and `git diff --cached --check` passed. A comparison with
  `63160f4` confirmed that `docs/backlog.md` was unchanged.

Physical TV and provider acceptance remains open in the parent backlog under
#26.

## Original isolated-worktree verification — 2026-11-23

The repository instructions changed during implementation to require a dedicated
worktree. The verified repair was moved to branch `fix/continue-watching-resume`
on local base `3ef9340`. Only this task's changes were transferred; unrelated
uncommitted features stayed in the original checkout. New video-only fixtures
are included, so the resume tests have no dependency on uncommitted audio work.

All commands below ran in the original isolated worktree and exited 0:

- `npm test`: **253 tests in 46 files passed**.
- `npm run test:browser -- tests/browser/vidy-resume.spec.ts tests/browser/playback-regressions.spec.ts tests/browser/continue-watching.spec.ts tests/browser/vidy-handoff.spec.ts --output /tmp/cinesphere-resume-isolated-browser`:
  **32 passed**, including all eight resume regressions. No expected failures.
- `npm run test:native`: **1016 Direct integration checks and 37 native policy
  checks passed**. Existing CS8602 warning in NetworkDeviceControls.cs remains.
- `npm run check:types`: passed.
- `npm run lint`: passed with zero warnings.
- `npm run check:format`: passed for all matched source/test/config files.
- `npm run build`: passed; existing Vite bundle-size advisory remains.
- `git diff --check` and `git diff --cached --check`: passed before commit.

Counts differ from the historical shared-checkout results below because the
original branch excludes unrelated, uncommitted features. Dependencies were read through
ignored local links; the original checkout was not changed during this pass.
No TV installation, phone/TV session or live-provider acceptance was performed.

## Final isolated-worktree verification — 2026-11-23

The repository instructions changed during implementation to require a dedicated
worktree. The verified repair was moved to branch `fix/continue-watching-resume`
on local base `3ef9340`. Only this task's changes were transferred; unrelated
uncommitted features stayed in the original checkout. New video-only fixtures
are included, so the resume tests have no dependency on uncommitted audio work.

All commands below ran in this worktree and exited 0:

- `npm test`: **253 tests in 46 files passed**.
- `npm run test:browser -- tests/browser/vidy-resume.spec.ts tests/browser/playback-regressions.spec.ts tests/browser/continue-watching.spec.ts tests/browser/vidy-handoff.spec.ts --output /tmp/cinesphere-resume-isolated-browser`:
  **32 passed**, including all eight resume regressions. No expected failures.
- `npm run test:native`: **1016 Direct integration checks and 37 native policy
  checks passed**. Existing CS8602 warning in NetworkDeviceControls.cs remains.
- `npm run check:types`: passed.
- `npm run lint`: passed with zero warnings.
- `npm run check:format`: passed for all matched source/test/config files.
- `npm run build`: passed; existing Vite bundle-size advisory remains.
- `git diff --check` and `git diff --cached --check`: passed before commit.

Counts differ from the historical shared-checkout results below because this
branch excludes unrelated, uncommitted features. Dependencies were read through
ignored local links; the original checkout was not changed during this pass.
No TV installation, phone/TV session or live-provider acceptance was performed.

## Historical shared-checkout verification — 2026-11-22

Before worktree isolation, the following checks ran against the shared checkout
and its additional uncommitted features. All successful checks below exited 0.

- `npm test`: **287 tests in 52 files passed** after the review fixes.
- `npm run test:native`: **1097 Direct integration checks and 37 native policy
  checks passed**. Existing CS8602 warning in NetworkDeviceControls.cs remains.
- `npx playwright test tests/browser/vidy-resume.spec.ts tests/browser/playback-regressions.spec.ts tests/browser/continue-watching.spec.ts tests/browser/vidy-startup.spec.ts tests/browser/vidy-handoff.spec.ts tests/browser/stream-subtitles.spec.ts tests/browser/cleaner-viewing.spec.ts --output /tmp/cinesphere-resume-verified`:
  **51 passed**, no expected failures or skips. This run emitted one Vite
  `[Unhandled error] Unknown Error: [object Event]` line during controlled error
  event injection; it did not cause a test failure. Other warnings were the
  existing chunk-size and Node color-environment notices.
- `npx playwright test tests/browser/vidy-resume.spec.ts --output /tmp/cinesphere-resume-own-fixture`:
  **8 passed** after replacing the uncommitted multi-audio dependency with this
  change's small independent video-only fixture. The production logic was unchanged.
- `npm run check:types`: passed.
- `npx eslint src/features/playback/resumeSeek.ts src/features/playback/useVideoPlayback.ts src/features/playback/Player.tsx tests/resume-seek.test.ts tests/browser/vidy-resume.spec.ts --max-warnings 0`: passed.
- `npx prettier --check src/features/playback/resumeSeek.ts src/features/playback/useVideoPlayback.ts src/features/playback/Player.tsx tests/resume-seek.test.ts tests/browser/vidy-resume.spec.ts`: passed on the final formatted files.
- `npm run build`: passed, 2 successful Turbo tasks restored from cache. Types
  were also checked directly above. Earlier Playwright server builds succeeded.
- `git diff --check` and `git diff --cached --check`: passed before commit.

RED/GREEN: removing expected-failure annotations produced two browser failures
(ignored seek stayed below 8 seconds; retry saved 0). The native fixture failed
on Vidy not seeking before accepting startup progress. The first native attempt
was terminated with 137; a direct dotnet rerun exposed the intended assertion,
then the final npm native command passed. The helper's five initial behavior
tests failed against a stub, then passed. Independent review identified two
additional issues; a near-end retry browser regression failed (8 vs >=11.7),
and an optimistic-setter unit regression failed before their fixes. Both now
pass in the final suites. The test for an in-flight seek was also corrected to
seed its getter at the target and assert no extra writes.

## Review and scope

Independent scoped review found no critical issues and two important issues,
both fixed with failing-then-passing regressions (near-end retry and optimistic
setter echo). Its minor test precision finding was addressed as part of those
regressions; no deferred minors. Review deliberately did not establish physical
TV or real-provider behavior. Those remain pending explicit user sign-off.

Rulings: initial implementation used the existing checkout, then moved to a
worktree when the repository instructions changed. Retry restores
actual confirmed progress even for a session initially started over. New fixture
files avoid committing the unrelated audio feature's media. A local commit is
authorized by AGENTS.md; no push, merge, or TV installation was requested.

The investigation was tracked as shared-checkout implementation item #29. The
original branch tracked physical acceptance under #1 (phone/Continue Watching)
and #15 (Vidy playback). The parent branch tracks physical acceptance under #26.

## Combined verification on the app reliability branch

The resume repair was integrated from `e9bd1a65` on top of the phone stream
framing fix (`dc7ef39`). The full automated check passed on the combined code.

- `DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' npm run check`
  exited 0. Type checking, lint, formatting, the web and phone builds, 308 unit
  tests, 252 web browser tests, 60 Direct browser tests, 1,097 native HTTP checks,
  and 37 native policy and bounds checks passed. All eight tasks succeeded.
- `git diff --check` and `git diff --cached --check` exited 0.

Physical TV and provider acceptance remains open under backlog #26.
