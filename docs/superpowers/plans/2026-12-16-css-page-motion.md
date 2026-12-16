# CSS Home/Details motion — 2026-12-16

User decision: use CSS everywhere, replacing View Transitions on TV and desktop.
Supersedes [the native transition plan](2026-12-16-shared-home-details-transition.md).

- [x] Replace snapshot capture with synchronous route updates, a CSS incoming-page
  fade, and at most two noninteractive artwork pairs for matching visible backdrop
  and logo movement. Keep focus, scroll, reduced motion and immediate interruption.
  Evidence: all 16 initial CSS behavior tests passed; type/lint/format checks
  exited 0 and 359 unit tests passed. No native transition API remains in `src`.
- [x] Replace native-API browser assertions with CSS movement, destination bounds,
  fallback, cleanup and rapid Back coverage, including 1080p/4K and large text.
- [x] Run types, lint, formatting, unit and focused browser checks; build/install
  the authorized TV revision and record build identity. Physical acceptance pending.
- [x] Record evidence, update backlog and commit only this task's changes.

Evidence: final focused suite passed all 20 tests (15.3s); types/lint/format each
exited 0; unit tests passed 359/359. Full `npm run build:tv` with the explicit
SDK/tool environment in the [completion record](../../completed-work.md#css-homedetails-motion-everywhere--2026-12-16)
exited 0, including 1,129 native HTTP and 37 policy/bounds checks, signing,
installation, launch, health and identity verification for `5fbf195a5a3a181b`.
Diff and staged checks passed; this task's source, tests and evidence are committed
together. Physical TV smoothness acceptance remains open under backlog #37.

## Main integration — 2026-12-16

Merged the CSS branch with main’s collection-focus fix, preserving both archive
entries in the sole merge conflict. `npm test` passed 361 tests; types, lint,
formatting and build checks exited 0. Combined transition/collection browser
verification passed all 25 tests (17.3s), using the exact command recorded in
[completed work](../../completed-work.md#css-transition-main-integration--2026-12-16).
The user authorized moving the uncommitted review workspace into main before
removing the merged task worktree. Timing logs were also preserved, and the dev
server moved to main at port 5187. No push or additional TV deployment.
