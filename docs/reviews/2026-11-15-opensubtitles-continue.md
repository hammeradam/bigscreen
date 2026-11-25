# Saved OpenSubtitles tracks for Continue Watching — 2026-11-15

Chosen OpenSubtitles files are remembered per exact movie or episode and
fetched again when that playback is resumed. The design is
[2026-11-15-opensubtitles-continue-design.md](../superpowers/specs/2026-11-15-opensubtitles-continue-design.md).
Only the saved file's identity and label are stored, plus a schema version
and timestamp; subtitle text stays out of storage as the user chose.

## Behavior

- A successful OpenSubtitles load stores a versioned record in the existing
  `settings` IndexedDB store under `saved-subtitle:<playbackKey>`
  (`src/lib/savedSubtitle.ts`, `src/data/repositories.ts`).
- On player mount for the same playback key, when the title preference is
  enabled, the player re-runs the native `search` in the saved language, finds
  the saved `fileId`, downloads it, stages it hidden, and activates the saved
  label (`src/features/playback/restoreSavedSubtitle.ts`,
  `src/features/playback/Player.tsx`).
- Opening the subtitle menu, choosing any track, or leaving the player aborts a
  pending restore. Off and any provider/Attached choice clear the record.
- A file that has dropped out of the top-40 results is cleared once and
  reported; transient failures keep the record and report a retry message.
- No cross-episode carryover: the next episode has no record and no search.

## Verification

- `npx vitest run tests/saved-subtitle.test.ts tests/storage.test.ts` — first
  run failed on the missing schema module; after implementing, the key test
  still failed because the optional-group regex accepted `movie:<id>:<season>:<episode>`;
  tightened to separate movie/tv patterns. Final: 13 passed.
- `npx playwright test tests/browser/opensubtitles.spec.ts -g "no provider tracks"`
  — failed with `savedSubtitle` undefined after selection, then passed after
  wiring the save path.
- `npx playwright test tests/browser/opensubtitles.spec.ts -g "restores the saved|turned off|another episode|cancels a pending"`
  — failed before the restore effect (no track, cancel case timed out because
  no search started); 4 passed after.
- `npx vitest run tests/restore-saved-subtitle.test.ts` — failed on the missing
  module, then 3 passed.
- `npx playwright test tests/browser/opensubtitles.spec.ts tests/browser/subtitle-preferences.spec.ts tests/browser/stream-subtitles.spec.ts tests/browser/continue-watching.spec.ts`
  — 28 passed, including a new stale-file case that asserts the clear and the
  inline message.
- `npm run check:types`, `npm run lint`, `npm run check:format` — all exit 0.
- `npm test` — 51 files / 280 tests passed.
- `npm run build` — exit 0; the existing Vite chunk-size advisory remains.
- `git diff --check` — exit 0.

## Limits and open work

- Every resume performs two provider requests and consumes download quota when
  the account has one; offline resume cannot restore.
- Restore requires the saved file to be in the current top-40 search window for
  that title and language.
- Records are tiny and unbounded per title; no pruning was added.
- No physical-TV or real OpenSubtitles request was performed. TV/provider
  acceptance remains open in the backlog.

## Execution decisions

The user chose re-fetching by file id over storing subtitle text, and exact
episode scope with no cross-episode carryover. The workspace already carried
extensive unrelated uncommitted changes, so nothing was committed or staged.

## Independent review follow-up

A fresh read-only reviewer found no Critical issues and two Important ones.

1. **Synchronous throw and season zero.** The key regex rejected `tv:<id>:0:<n>` (specials), while `playbackKey` and the native host accept season 0; and the non-`async` repository arrows threw the Zod error synchronously, so the `.catch` in the hook never attached. Fixed by widening the key to `tv:[1-9]\d*:\d+:[1-9]\d*` and making `setSavedSubtitle`/`clearSavedSubtitle` async. New storage test observed failing on the synchronous throw, then passing.
2. **Transient-failure path was untested.** Added a browser case where search returns a provider error: one alert, record kept, no track, subtitle control still usable. The behavior was already correct, so the test passed on its first run as a regression pin.

After the fixes:

- `npx vitest run tests/saved-subtitle.test.ts tests/storage.test.ts` — 14 passed.
- `npm test` — 51 files / 281 tests passed.
- `npx playwright test tests/browser/opensubtitles.spec.ts tests/browser/subtitle-preferences.spec.ts tests/browser/stream-subtitles.spec.ts tests/browser/continue-watching.spec.ts` — 29 passed.
- `npm run check:types`, `npm run lint`, `npm run check:format`, `npm run build`, `git diff --check` — exit 0.

Deferred minors from the review: the saved-track write failure reports the
preference-save message; the preference label (128) and record label (256) use
different truncations; a mid-playback change to the global subtitle preference
can re-run a completed restore; two negative browser cases use a fixed timeout;
the restore helper does not comment that the search language must stay the
record's language.
