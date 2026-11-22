# Remember an OpenSubtitles track for Continue Watching

Status: approved by the user 2026-11-15 (“2, just the exact episode”) and
implemented; see the [implementation record](../reviews/2026-11-15-opensubtitles-continue.md).
Supersedes only the sentence “Downloaded subtitle persistence retains the
current session limitations” in
[the subtitle experience design](2026-11-14-subtitle-experience-design.md).

## Intent

A viewer picks a subtitle from OpenSubtitles, stops watching, and later uses
Continue Watching for the same movie or episode. Today the downloaded WebVTT is
session-only, so the track is gone. Remember the chosen OpenSubtitles file per
exact movie/episode and fetch it again automatically on resume.

## Approaches

1. Store the downloaded WebVTT in IndexedDB. No network on resume, but keeps
   subtitle text on the TV.
2. **Remember the OpenSubtitles file id and fetch it again (selected).** Keep
   only metadata locally; every resume re-runs the native search and download.
   Chosen by the user over local content storage.

## Behavior

- When an OpenSubtitles result loads successfully, save
  `{ fileId, language, label }` keyed by `playbackKey(media, episode)`
  (`movie:<id>` or `tv:<id>:<season>:<episode>`).
- On player mount for that key, if the title's subtitle preference is enabled
  and a record exists, search again in the saved language, find the saved
  `fileId` in the results, download it, stage it hidden, and activate it with
  the saved label. This covers Continue and Start over identically.
- No cross-episode carryover: the next episode has no record and no automatic
  search.
- Any explicit subtitle choice (provided track, Attached subtitles, or Off)
  deletes the record, so a later resume never overrides the last choice.
- Opening the subtitle menu cancels a pending restore; leaving the player
  cancels it too. A restore never blocks playback or focus.
- Restore failures are non-fatal: the current state stays, the menu still
  works, and one non-blocking message explains that the saved subtitle could
  not be restored. A transient failure keeps the record; a result set that no
  longer contains the file clears it.

## Constraints

- The native host only permits downloading a file id returned by the latest
  search in the same process, so restore is `search` then `download`; no native
  service change and no weakening of that guard.
- Search results are the top 40 by download count for the title and language.
  If the saved file has fallen out of that window, it cannot be restored and is
  reported as no longer available.
- Each resume performs two provider requests and consumes download quota when
  the account has one; this is the accepted cost of not storing content.
- Metadata only: no subtitle text, no provider documents, no credentials.
  A record is roughly a few hundred bytes.
- Record schema is versioned and validated with Zod, stored in the existing
  `settings` object store under `subtitle-download:<playbackKey>`. No new
  dependency, no store migration.

## Verification

- Unit: accept/reject the saved-track schema; repository round-trip and clear.
- Browser: after an OpenSubtitles selection, remounting the same playback
  triggers search/download and activates the saved label; Off and a provider
  track clear it; a pending restore is cancelled by opening the menu.
- Regressions: subtitle preference, OpenSubtitles, stream subtitle and
  Continue Watching browser suites; `npm test`, `npm run check:types`,
  `npm run lint`, `npm run check:format`, production build.
- No physical-TV or real OpenSubtitles check is claimed without explicit user
  sign-off.

## Out of scope

Local subtitle text caching, cross-episode language memory, automatic search
for the next episode, offline restore, native service changes, subtitle
appearance or timing.
