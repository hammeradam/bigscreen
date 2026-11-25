# Subtitle experience redesign — 2026-11-14

Implemented the approved [design](../superpowers/specs/2026-11-14-subtitle-experience-design.md).
Track selection now has title context, current-track summary, checked rows and
separate discovery. Active downloaded subtitles get a checked row that returns
to playback without claiming a provider track. Search has a direct language
picker (including regional code preservation), readable release rows, separate
search/download feedback, error retry focus and nested Back navigation.

Extracted SubtitleMenu from PlayerModals and kept native service/playback contracts.
Setup save ignores aborted work. No dependencies were added and no build was installed.

## Verification

All final commands returned exit 0:

- `npx playwright test tests/browser/opensubtitles.spec.ts tests/browser/subtitle-preferences.spec.ts tests/browser/stream-subtitles.spec.ts --workers=1 --reporter=line` — 16 passed in 26.9s.
- `npm test` — 271 tests across 49 files passed.
- `npm run check:types` — no TypeScript errors.
- `npm run lint` — no errors/warnings.
- `npm run check:format` — all matched files use Prettier style.
- `npm run build` — production build succeeded; Vite reported its large-chunk advisory.
- `git diff --check` — no whitespace errors.

Initial RED checks reproduced missing redesigned interactions. Visual review
reproduced a focus contrast problem (1.17:1) and independent code review found
a capped-grid issue that compressed wrapped release rows. Scoped focus surfaces
and content-sized grid rows resolve these; the final browser run includes both
regressions. A first long-track test used labels beyond the existing 64-character
transport bound; it was replaced with a reachable search-result regression.
Concurrent early red test runs also collided in Playwright's shared artifacts;
final verification was serial and passed.

## Screenshots

Actual React components rendered locally with fixture tracks/results at
1920×1080, captured with Playwright and visually inspected. These are not real
provider results or physical-TV captures. Shared preview snapshot failed twice
with “Preview automation snapshot timed out after 15000ms”; Playwright was used
as fallback. Temporary preview tabs and capture server were closed afterward.

- [Tracks](../../output/subtitle-experience/01-tracks.png)
- [Language picker](../../output/subtitle-experience/02-languages.png)
- [Results](../../output/subtitle-experience/03-results.png)
- [Screenshot gallery](../../output/subtitle-experience/screenshots.html)

## Acceptance pending

No installation was performed. On the TV, check viewing-distance readability,
long-list remote navigation, language and setup Back behavior, real-provider
errors/downloads and successful subtitle replacement. Physical-TV/provider
acceptance requires explicit user sign-off; tracked in backlog item 24.
