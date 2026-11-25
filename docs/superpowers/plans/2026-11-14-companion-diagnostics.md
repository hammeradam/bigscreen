# Companion Diagnostics Implementation Plan

> Implement inline with superpowers:executing-plans. User approved the design on 2026-11-14.

**Goal:** Expose TV and phone diagnostics in the paired mobile companion.
**Architecture:** Authenticated journal endpoint, bounded phone event store,
visible-only diagnostics polling and a dedicated React view.
**Tech stack:** React, TypeScript, existing C# HTTP host, Vitest and Playwright.
**Spec:** [Approved design](../specs/2026-11-14-companion-diagnostics-design.md).

Open work remains solely in [backlog item 19](../../backlog.md#19-validate-companion-diagnostics-on-phone-and-tv).

## Constraints and review focus

No credentials, source URLs, text values or raw request bodies in logs/exports.
Keep 200 phone events, preserve TV journal bounds. Poll every two seconds only
when the view/page is visible; cancel on close and avoid overlapping requests.
Test revoked authentication, missing/older hosts, stale/released telemetry,
malformed data, hidden-page cleanup, filtering and safe exports. Device checks
require user sign-off. Preserve unrelated workspace changes; do not commit them.

## Completed implementation sequence

1. Add regression tests for safe bounded phone logs, normalized journal fields,
   stale/released player display, authenticated diagnostics and view lifecycle.
   Run targeted checks and record the expected missing-feature failures.
2. Implement `src/phone/core/diagnostics.ts` for logs, journal normalization and
   freshness. Instrument transport requests and remote connection transitions
   using controlled categories, without bodies or arbitrary exception messages.
3. Add GET `/api/diagnostics` in `RemoteServer.cs`, validating through the
   existing session route before accessing the journal. Return bounded journal.
4. Add `src/phone/components/Diagnostics.tsx`, wire into `App.tsx` and style in
   `phone.css`. Refresh with cancellation/timeout, render facts/log filter and
   export an allowlisted report. Keep the diagnostics accessible on disconnect.
5. Run unit/native/phone browser checks, types, targeted lint/format and builds.
   Review the resulting diff, fix findings, record exact evidence, and move the
   completed implementation out of the backlog; retain physical acceptance.

Progress/evidence: all five steps complete; [final verification and review record](../../reviews/2026-11-14-companion-diagnostics.md).
Initial `npx vitest run tests/phone-diagnostics.test.ts` failed because the new
module did not exist. Native regression failed at paired diagnostics access;
phone-journal privacy regression then failed because PhoneSnapshot did not exist.
After implementation: `npm test` passed 264 tests; `npm run test:native`
passed 1031 HTTP and 37 policy checks (existing CS8602 warning). First two
phone browser regressions passed. Final follow-up: 267 unit tests, 1035 native HTTP + 37 policy checks, 60 phone browser tests (2 diagnostics tests rerun after review fixes); types, lint/format and Direct/phone builds passed.
Ruling: expose a sanitized phone-specific journal projection because the local
crash journal includes raw unhandled exceptions; omit process/health samples.
No installation or device acceptance claimed.
