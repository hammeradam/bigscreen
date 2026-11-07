# Observed provider progress — 2026-11-07

User requested saving provider progress using the existing phone seek-bar
observations. The same validated native reading now drives live phone playback
and saved Continue Watching positions; no provider event API was assumed.

The native host binds each reading to its current navigation generation and
trusted title/episode context. Delayed samples from old documents, unavailable
video, non-finite values and impossible time/duration pairs are rejected. A
bounded app-private atomic JSON store keeps the newest 500 observed positions,
writes periodically and flushes on pause/return. A valid zero position is saved
when observed; an unavailable video does not reset progress to zero.

The paired phone library overlays these same readings. On return/startup, the
trusted app imports newer records into IndexedDB, preserving newer local edits
and not resurrecting removed entries. Records carry positionKnown so a bookmark
alone never claims a timestamp. Completion uses the existing watched threshold.

Known positions offer Continue / Start over on the phone and TV. Cast choices
preserve the provider. The native host interprets the desired startAt target,
uses the existing currentTime seek path, and confirms a video reading at the
requested position before persisting it. It does not rely solely on .buzz
honoring the query. Seeking retries are bounded; failed seeks do not manufacture
the requested timestamp. Continue and Start over persist the resulting observed
position. A resume-dialog focus restoration race found by browser tests was
fixed so closing a modal does not steal focus into a different screen.

Validation:

- `npm run check:types` and `npm run lint` — exit 0.
- `npm test` — exit 0, 33 files / 183 unit tests passed, including newer-provider
  position import, deletion/newer-edit protection and web resume/start-over.
- `npx playwright test tests/browser/direct-cursor.spec.ts tests/browser/playback-regressions.spec.ts`
  — exit 0, 23 passed. Covers import after return, Continue and Start over,
  timestamp URLs, durable bookmarks, host readiness and player focus recovery.
  The Direct-host fixture now installs its marker before app bootstrap, avoiding
  a test-only race that could skip startup import.
- `npx playwright test --config playwright.direct.config.ts -g 'phone library refreshes|browse can replace|browse searches and casts|observed provider progress'`
  — exit 0, 4 passed, including observed provider position and Start over on phone.
- `npm run test:native` — exit 0, 859 HTTP integration and 29 native policy checks.
  Tests prove that the live phone bar and collection share a timestamp, records
  survive restart, invalid/stale readings are rejected, and actual readings
  confirm resume/start-over. Existing nullable warning in NetworkDeviceControls
  remains unrelated to this change.
- `TIZEN_CLI=/Users/hammeradam/tizen-studio/tools/ide/bin/tizen SDB_CLI=/Users/hammeradam/tizen-studio/tools/sdb npm run build:tv -- --connect 192.168.1.87:26101 --device QE65S90FATXXH`
  — exit 0; TV/phone/native builds passed, native checks passed, package signed,
  installed over the existing app, launched and build `eb55ea5d0d1c6521` verified.

Physical provider/phone/TV acceptance remains pending explicit user sign-off in
backlog item 1. The accessible top-level video limitation is unchanged: if the
phone cannot read that video, new progress cannot be observed by this path.
