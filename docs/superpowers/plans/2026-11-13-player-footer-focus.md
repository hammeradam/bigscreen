# Native player footer focus repair

User report 2026-11-13: subtitles cannot be selected because focus goes to Next.
Root cause: the full-width timeline uses geometric nextFocus; its center is closer
to the right-aligned Next action than the left captions icon. Footer entry has no
logical priority, and geometry rather than control order governs traversal.

Repair scope: player-local keyboard routing. Down from timeline focuses the first
available footer control (Subtitles, Audio, Next). Left/Right stay within enabled
footer controls in DOM order without wrapping. Up returns to timeline. Keep
Left/Right seeking on timeline unchanged; leave global navigation/dialogs alone.
No subtitle availability changes, no playback/provider changes, no TV deployment.

Status: complete — repair and automated verification finished. Existing backlog item 12 owns
open player work; preserve unrelated and earlier uncommitted changes.

Tests: reproduce with subtitles enabled and Next available; verify Down enters
captions, Enter toggles, Right/Left reach Next/captions and Up returns to timeline.
Existing no-subtitles Next and audio-only entry cases must keep working. Run
focused browser suites, unit suite, types/lint/format/build and diff checks.
Physical TV acceptance remains pending explicit user sign-off.


Verification evidence:
- Initial regression setup lacked the next episode's saved source, so Next was
  absent. Added that source; `npx playwright test tests/browser/review-fixes.spec.ts -g 'timeline enters subtitles'`
  then exited 1 at the intended captions-focus assertion after ArrowDown.
- Implemented timeline Down and footer Left/Right/Up handlers in PlayerControls,
  using existing focusableElements filtering to skip disabled/hidden controls.
- `npx playwright test tests/browser/review-fixes.spec.ts tests/browser/audio-tracks.spec.ts tests/browser/stream-subtitles.spec.ts tests/browser/subtitle-preferences.spec.ts tests/browser/cleaner-viewing.spec.ts tests/browser/skip-intro.spec.ts`
  exited 0: all 28 passed. Coverage includes enabled Subtitles + Next, Subtitles
  + Audio, unavailable-subtitles fallback to Next/Audio, no horizontal wrapping,
  subtitle activation, Up restoration, dialogs, existing seeks and intro behavior.
- `npm run check:types && npm run lint && npm run check:format && npm test && npm run build`
  exited 0: type/lint/format/build passed; 259 unit tests passed. Existing
  production large-chunk warning remains.
- `git diff --check` exited 0.

No global spatial-navigation change or deployment. Physical TV focus acceptance
remains pending explicit user sign-off; no package installed or launched.
