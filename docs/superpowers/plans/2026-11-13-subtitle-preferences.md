# Per-title subtitle preferences

User requested implementation 2026-11-13: remember enabled English subtitles
next time a title is played. Approved scope: movie/series preference, including
series episodes, explicit Off, existing captured and external subtitle paths.

Design: validated version-1 {enabled, label} records in the existing IndexedDB
settings store under subtitle-preference:<movie|tv>:<id>. No schema-version bump,
new dependency, provider protocol change or global subtitle preference mutation.
Default behavior stays for titles without a record. Persist captured languages
only after a successful VTT claim; explicit Off and external-track toggles save
immediately. Late preference reads cannot overwrite a manual choice. Report
storage failures without preventing subtitle use.

Restore an exact normalized label first; allow only unambiguous bare-language
aliases (English/en/eng, Hungarian/hu/hun/Magyar, etc.). Preserve named variants
such as SDH/forced rather than silently switching. If unavailable, keep the saved
choice but stay off; do not choose another language. Automatic restore does not
rewrite the preference. Never persist VTT text, blob URLs or stream identifiers.

Status: complete — implementation, independent review and automated verification finished. Single open-work list: docs/backlog.md #12.

Files: subtitlePreferences.ts for schema/matching; repositories.ts for durable
read/write; useTitleSubtitles.ts for restore/save and captured/external state;
Player.tsx for hookup. Existing captured-subtitle transport remains unchanged.

Tests: storage and language matching unit cases; real browser captured player
reopen/reload, series episode sharing, title isolation, Off, unavailable language,
late-read/manual-choice race, failed claim and external-track toggle restoration.
Run regression red then green, full unit/static/build checks and relevant browser
suites; run Direct/native regressions. Preserve all existing uncommitted player
and unrelated Vidy changes. No deploy or physical TV/provider acceptance implied.


Progress and evidence:
- Initial storage/matching regression run exited 1: new methods/module absent.
  `npm test -- tests/storage.test.ts tests/subtitle-preferences.test.ts` then
  exited 0 with 12 tests after implementation.
- Initial `npx playwright test tests/browser/subtitle-preferences.spec.ts`
  exited 1 with three missing-persistence failures before Player wiring.
- After wiring, `npx playwright test tests/browser/subtitle-preferences.spec.ts tests/browser/stream-subtitles.spec.ts`
  exited 0: four tests passed, including the original subtitle-selection case.
- Expanded `npx playwright test tests/browser/subtitle-preferences.spec.ts`
  exited 0: five passed, adding delayed-read/manual-selection protection and
  external-track On/Off restoration overriding the global default.
- `npm run check:types && npm run lint && npm run check:format && npm test`
  exited 0: all static checks and 257 unit tests passed.

The new hook owns title restore/save, successful manual-claim persistence and
external enabled state; captured transport continues to claim session VTTs.
Preference restore never saves automatically, and cannot rewrite an unavailable
language. Plain-track default follows the restored state to avoid briefly showing
subtitles when a stored Off choice is still being read.

Full repository checks and independent review completed; see final evidence below. No TV install/launch.


Independent review completed with no actionable correctness findings. The full
`npm run check` exited 0: type checking, lint, formatting, production and phone
builds, 257 unit tests, all 189 browser tests, 58 Direct tests, 1003 Direct HTTP
integration checks and 37 native policy/bounds checks passed. The production
build retains the existing large-chunk warning. Browser coverage includes the
existing default-Off/captured switch case, five new persistence cases, and prior
seek/next/intro/recovery flows. No live provider or physical TV sign-off claimed.


Final `git diff --check` exited 0. No unresolved review findings. Preference
records contain only version, enabled state and selected label; VTT text, session
IDs and blob URLs remain ephemeral. Physical TV/provider restoration acceptance
remains pending explicit user sign-off; no installation or launch performed.
