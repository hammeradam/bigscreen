# Continue Watching follow-up — 2026-11-25

The current branch (base `e167e51`) still reproduces both November 22
Vidy resume failures. The production repair exists in three local histories
(`c46e027`, `e9bd1a6`, and `dd42ef6`). None is an ancestor of local
`main` (`3f62311`) or the investigation base. The repository has no remote
configured. The running TV build could not be identified.

## Source and browser evidence

- On `main`, `useVideoPlayback.ts` assigns `currentTime` on metadata and
  starts playback without confirming the seek. The investigation base adds a
  first-load progress guard. It opens the guard immediately after assigning
  `currentTime` and leaves it open through retry. Its native host parses only
  `startAt` while Vidy supplies `progress`.
- The repaired branches share the seek-confirmation helper. The playback hook
  additionally resets its gate on retry, and native fallback recognizes Vidy's
  timestamp. The hook and helper are identical between `c46e027` and `e9bd1a6`.
  The combined branch's prior full check and limitations are in
  the repair record at
  `docs/reviews/2026-11-22-resume-reliability-fix.md` on `c46e027`.
- `npm ci` installed the test dependencies with existing TypeScript peer
  dependency warnings.
- `npm run test:browser -- tests/browser/vidy-resume.spec.ts --reporter=json`
  exited 0 with two ordinary passes (Continue and Start over), two expected
  failures, and zero unexpected failures. Dropping the first seek left playback
  at 4.177102 seconds by the assertion deadline for an 8-second target. An early
  sample during retry replaced the saved 8-second position with zero. The
  browser suite uses controlled event sequences and does not establish the
  event sequence on the TV.
- A Node EventTarget probe ran the exact helper from `c46e027` via
  `git show c46e027:src/features/playback/resumeSeek.ts` and
  `node:module.stripTypeScriptTypes`. With the setter ignoring the write and
  a subsequent `timeupdate` reporting 7.6 seconds, the helper confirmed the
  8-second target. The repaired hook calls `play()` while confirmation is
  pending, so ordinary playback can satisfy the tolerance if it reaches a
  short target within the deadline. The probe establishes the confirmation
  condition. The visible effect on a TV remains unverified.

## Deployment evidence

The November 15 and November 22 records describe repairs and local verification
without installation. `sdb devices` initially showed the QE65S90FATXXH.
A direct GET of `/tv/build` returned HTTP 403 (curl exit 22). The loopback
forward attempt reported target not found, and a subsequent `sdb devices`
showed no attached devices. No installed build identity or physical playback
result was obtained. The TV was neither deployed to nor launched.

At the time of investigation, backlog #29 tracked integration and the remaining
confirmation case. The integration moved the remaining case to #30. Backlog
#26 tracks installed-build identification and physical acceptance. This
investigation changed documentation only. `git diff --check` and
`git diff --cached --check` passed on the documentation changes.

## November 25 integration verification

- `DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' npm run check`
  exited 0 on the combined resume and phone framing changes. All eight tasks
  passed, including 308 unit, 252 web browser, and 60 Direct browser tests.
  All eight Vidy resume browser cases passed as ordinary tests.
- After incorporating the Vidy overlapping-download change,
  `DOTNET_BIN='/Users/hammeradam/Documents/ChatGPT/big screen/.local/dotnet6/dotnet' npm run test:native`
  exited 0 with 1,103 integration and 37 policy checks. The existing CS8602
  warning remains.
- `git diff --check main` and `git diff --cached --check` exited 0.
