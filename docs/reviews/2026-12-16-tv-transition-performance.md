# Home/Details TV transition performance — 2026-12-16

Status: investigation recorded; performance repair and physical acceptance remain
open in [backlog #37](../backlog.md#37-cinesphere-visual-overhaul). This record
supplements the [shared-transition plan](../superpowers/plans/2026-12-16-shared-home-details-transition.md).

The user reported slow-motion navigation and clarified that it also occurred
before the composite backdrop revision. No physical acceptance is claimed.

## Measurement

Resumed the previous session's temporary `transitionProbe.ts`. The probe wrapped
`document.startViewTransition`, recorded `updateCallbackDone`, `ready`, and
`finished`, sampled animation timing with requestAnimationFrame, and automatically
opened the focused Home hero and returned with Back after 1.8 seconds. It posted
only timing/environment/animation data to a local LAN collector. No credentials
or provider data were collected. The probe and import were removed afterward.

Environment: physical QE65S90FATXXH, reported Tizen 10.0 / Chromium
130.0.6723.116, 1920 × 1080 CSS pixels, DPR 1, four logical processors,
OS reduced motion false, document focused. This is measured in the packaged
Direct WebView, not the desktop development browser. Earlier desktop captures
that rejected `ready` while unfocused are not TV performance evidence. The
previous successful 139ms-ready / 403ms-finished TV sample was a no-op rather
than an actual route change.

Baseline build `6ae8c30638aa5842` from source `1efcc1d` plus temporary probe:

| Navigation | Ready | Finished | Selected frame gaps |
| --- | ---: | ---: | --- |
| Home → Details | 330.3ms | 824.6ms | 79.3, 99.5, 109.8ms |
| Details → Home | 315.5ms | 759.8ms | 113.2, 84.6ms |

Animations reported their intended durations (180ms page fade, 240ms shared
motion). Navigation spends substantial time preparing snapshots and misses
frames after readiness. Merely shortening CSS durations does not address the
measured preparation cost. These requestAnimationFrame samples are main-thread
observations, not a GPU trace or proof of the exact renderer bottleneck. The
probe itself also adds measurement overhead.

## Experiments

1. Override additive snapshot blending with normal blending and remove image-pair
   isolation. Build `edc7405f489787ae`: open ready 432.5ms / finished 853.0ms;
   Back ready 325.1ms / finished 738.9ms. Synchronous route update costs were
   109.6ms and 160.8ms. No consistent total-time improvement; discarded.
2. Remove only the `catalog-page` snapshot, retaining shared backdrop/title
   snapshots. Build `5499c25ea756c55b`: open ready 304.3ms / finished 778.3ms;
   Back ready 212.2ms / finished 664.7ms. A 201.4ms frame gap remained on open.
   Some preparation improvement, insufficient to remove the stalls; discarded.
3. Keep the page fade and replace shared-group width/height interpolation with
   constant destination dimensions and translate/scale keyframes using measured
   source/destination bounds. Build `54d931c14194fdf9`: open ready 377.9ms /
   finished 868.3ms; Back ready 249.0ms / finished 708.1ms. Gaps of 125.1ms and
   163.3ms remained. Discarded. A preliminary build `576d054bef1d3a63` could not
   apply this experiment because Chromium 130 exposed the final native
   keyframe dimensions as `auto`; it is not evidence for the transform approach.

These are single navigation pairs per build, not a statistically controlled
benchmark. No experiment is retained as a performance fix. The evidence supports
reconsidering snapshot-based motion on this TV; it does not prove that the View
Transitions API alone causes all route-rendering cost.

Raw local captures are ignored under `artifacts/transition-performance/`:
`baseline.log`, `blending.log`, `no-page-snapshot.log`, and `all-captures.log`.
Their measured results are preserved here so this record does not depend on
ignored artifacts surviving.

## Next decision and verification

User decision received: “just css everywhere”. The
[CSS replacement plan](../superpowers/plans/2026-12-16-css-page-motion.md)
replaces View Transitions on TV and desktop. The experiments above remain
historical measurements of the discarded snapshot path.

- Initial `npm run build:tv -- --no-tests` exited 1 because this worktree lacks
  the local .NET SDK. Retried with the root checkout's SDK and explicit tool paths.
- Five diagnostic builds (baseline, three effective experiments and the
  preliminary transform probe) used
  `DIRECT_DOTNET='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' TIZEN_CLI=/Users/hammeradam/tizen-studio/tools/ide/bin/tizen SDB_CLI=/Users/hammeradam/tizen-studio/tools/sdb npm run build:tv -- --no-tests`.
  Each exited 0 after signing, install, launch, startup health and installed-build
  identity verification. Native integration checks were deliberately skipped for
  temporary probes. Baseline transfer retried successfully after reconnect.
- `DIRECT_DOTNET='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' TIZEN_CLI=/Users/hammeradam/tizen-studio/tools/ide/bin/tizen SDB_CLI=/Users/hammeradam/tizen-studio/tools/sdb npm run build:tv`
  exited 0 with native checks enabled, restoring the original application without
  the probe or experimental rendering changes. Signed, installed, launched and
  verified build `1ff52851a59e24f4`; native tick age 25ms, app heartbeat age 404ms.
  The manifest is based on `1efcc1d` and marked dirty because investigation
  documentation was being edited. Installation success is not physical motion
  acceptance.
- `npm run test:browser -- --config .local/playwright.verify.config.ts tests/browser/shared-page-transition.spec.ts tests/browser/page-transition.spec.ts`
  exited 0: all 16 tests passed in 30.2 seconds. This isolated development-server
  config used port 5188 and the repository fixtures, covering focus/scroll,
  rapid Back, shared-element guards and immediate fallbacks.
- Documentation diff reviewed; `git diff --check` and final
  `git diff --cached --check` exited 0 after removing a trailing blank line
  flagged by the first staged check. No application source changes remain.
  The local collector was stopped.
