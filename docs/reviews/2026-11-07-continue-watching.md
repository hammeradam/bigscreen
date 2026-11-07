# Continue Watching repair — 2026-11-07

The provider-position limitation recorded below was superseded on 2026-11-07
by [observed provider progress](2026-11-07-observed-provider-progress.md).
Historical test evidence is retained.

User reported an empty phone collection, no TV shelf after opening external
movies, and requested a saved timestamp with Continue / Start over choices.
Saved titles and viewing history remain separate collections.

External provider starts were not written to viewing history. Direct provider
launches now await a durable IndexedDB bookmark containing title, episode and
provider, then republish the library before leaving the app. Bookmarks have no
invented timestamp; zero seconds/duration represent an unknown position. The
storage schema preserves the provider field; the browser regression initially
caught that the schema stripped it, and passes after the schema fix. TV and phone
collections include these unfinished bookmarks and reopen their provider.
Mark watched/remove still work. Previously opened titles cannot be backfilled
with real positions that were never observed.

A host startup race could drop the initial library handover before the native
host recognized the app document. Native PageLoaded now requests republishing;
the app republishes library, progress and catalog credentials only over its
existing trusted bridge. The early-handover browser test failed before this
change and passes afterward. No provider document is granted handover trust.

For native-video records with a real saved position, the TV now prompts before
playback. Phone Continue Watching offers Continue from the saved time, Start
over, or Cancel. The explicit choice travels through the cast command and
provider-return marker and bypasses a redundant second TV prompt. Existing
native playback persistence and seek clamping remain in use. External bookmarks
are labelled Open player and do not show an unverified progress bar.

Exact VidSrc/Cinezo timestamp tracking and seeking remain unresolved: the
configured providers have no verified documented timestamp/seek contract, and
cross-origin player frames are inaccessible to the current host inspector.
The requested exact external resume behavior stays open in backlog item 2.
Bookmarks are not claimed to provide it.

Checks completed:

- `npm run check:types` — exit 0.
- `npm run lint` — exit 0.
- `npm test` — exit 0, 33 files / 180 tests passed.
- `npm run build` and `npm run build:phone` — exit 0.
- `npx playwright test tests/browser/direct-cursor.spec.ts tests/browser/playback-regressions.spec.ts`
  — exit 0, 20 tests passed, including durable provider bookmarks, native-ready
  republishing, native resume and source-editor restart regressions.
- `npx playwright test --config playwright.direct.config.ts -g 'phone library refreshes|browse can replace|browse searches and casts'`
  — exit 0, 3 tests passed; phone Continue and Start over choices are exercised.

`TIZEN_CLI=/Users/hammeradam/tizen-studio/tools/ide/bin/tizen SDB_CLI=/Users/hammeradam/tizen-studio/tools/sdb npm run build:tv -- --connect 192.168.1.87:26101 --device QE65S90FATXXH`
exited 0: 838 HTTP integration checks and 29 native policy checks passed; signed,
installed over the existing app, launched and verified build `4e7b62839c176c46`.

Physical TV/phone/provider acceptance is pending explicit
user sign-off. No physical check is marked passed.

## VidSrc launch timestamp — 2026-11-07

User requested that VidSrc open with the timestamp. `vidsrcUrl` now takes a
finite nonnegative start time and emits `startAt` for a positive whole-second
position, for movies and episodes. EmbeddedPlayer receives the saved unfinished
position from the library. Completed entries do not forward their end position;
reopened completed bookmarks reset their old position. No provider was changed.

- `npx vitest run tests/providers.test.ts` first reproduced the missing query.
- `npm run check:types`, `npm run lint`, `npm test` exited 0; 181 unit tests passed.
- `npx playwright test tests/browser/direct-cursor.spec.ts` exited 0, 8 passed.
- `npx playwright test tests/browser/playback-regressions.spec.ts -g 'VidSrc launch URL'`
  exited 0, 1 passed; an actual Direct launch URL includes `startAt=2`.
- `TIZEN_CLI=/Users/hammeradam/tizen-studio/tools/ide/bin/tizen SDB_CLI=/Users/hammeradam/tizen-studio/tools/sdb npm run build:tv -- --connect 192.168.1.87:26101 --device QE65S90FATXXH`
  exited 0; built, signed, installed, launched and verified `8652af451655653e`.

The startAt contract is published at https://vidsrc.sh/vidsrc/docs/; honoring it
on the configured .buzz mirror is not physically signed off. This does not
create an ongoing VidSrc timestamp feed, which remains backlog item 2.
