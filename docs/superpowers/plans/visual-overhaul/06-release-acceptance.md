# Phase 6 — Integration and release acceptance

Start from a clean integration candidate containing Phases 1–5. Own the
cross-surface verification record and release evidence. Send reproducible
regressions to their phase owners or reopen the affected checklist item.
Review the [release checklist](../../../acceptance.md) before touching a TV.

## 1. Verify the integrated candidate

- [ ] Record the candidate commit, worktree state, toolchain versions and
  fixture inputs. Confirm each phase was built against the expected token
  and overlay APIs. Check overlapping App and CSS changes after integration.
- [ ] Run the full repository checks and build-only Direct package command
  below. Retain the output, counts and artifact identity. On a failure record
  the failing command and reason, then rerun the affected check after the
  fix and the integrated pipeline on the actual candidate.
- [ ] Repeat the Phase 1 captures at both TV sizes and the phone viewport
  matrix. Compare equivalent fixtures, artwork, text sizes and input
  paths. Check contrast, focus/selection, slow/loading/error states,
  clipping and reduced motion. Compare exact arrows/OK/Back counts with
  the baseline and document any intentional differences.

```sh
npm run check
npm run test:native
npm run build:direct
git diff --check
```

`npm run build:direct` is the development-signed package build and does
not contact the TV. Record the SDK prerequisite if it blocks the build.
Follow the app release process for the TV-compatible signed package.

## 2. Verify an authorized TV and phone session

- [ ] Confirm authorization for the physical update. Record the signed
  artifact, manifest/build ID and SHA-256, with the previous signed rollback
  package. Use the [release checklist](../../../acceptance.md) for signing
  checks, update-in-place, launch, health and identity. Keep installation
  evidence separate from observation and sign-off.
- [ ] On the QE65S90F at viewing distance, walk first run or setup recovery,
  Home → Search → Details → Play → Back, Continue Watching → Resume or
  Start over, and season → Episode 1. Check remote/pointer focus, larger
  text, missing artwork and app/phone Back. Record the real model/runtime
  and any differing behavior.
- [ ] With the phone, exercise scan and approval, sleep/wake reconnect,
  navigation, typing, casting and power confirmation. In the player,
  exercise audio/subtitle selection, hold-to-seek, skip intro, autoplay
  cancel and playback recovery. Review captured/external provider handoff
  and return for the providers in scope. Use the existing provider-specific
  acceptance rows where a live account, title or device is unavailable.
- [ ] Record explicit user sign-off for each physical surface or provider
  being closed. If the build is rejected, follow the agreed rollback path
  under the release checklist and record its outcome.

## 3. Close the record

- [ ] Record exact commands and outputs, candidate and device build identity,
  capture locations, unresolved issues and user sign-off in a dated review.
  Keep a blocked manual check open even when all automated checks passed.
- [ ] Close backlog item 37 when its completion condition is met, move its
  evidence to the completed record and renumber any remaining rows affected.
  Update earlier acceptance rows only when the evidence covers them and
  the user explicitly signed off.

Phase exit requires one release record that identifies the built and observed
artifact, records visual and functional evidence, and distinguishes each
accepted, failed or still-pending check.
