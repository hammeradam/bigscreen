# Volume changes preserve hidden playback controls

2026-11-14: Implementation complete; not installed at the user's request.
Physical TV acceptance remains pending in [backlog item 25](../backlog.md).

The player previously revealed its controls for every non-Back key and for
video volumechange events. Volume up/down/mute now bypass the chrome wake
handler without consuming the event, and volumechange no longer reveals the
controls. Standard AudioVolume key names and Samsung key codes 447–449 are
covered. Existing navigation, playback and seek handling is preserved.

Verification:

- `npx playwright test tests/browser/cleaner-viewing.spec.ts -g 'volume input' --workers=1`
  before the fix: exit 1, all seven new cases failed because controls became visible.
- `npx playwright test tests/browser/cleaner-viewing.spec.ts --workers=1`
  after the fix: exit 0, 14 passed, including the seven volume cases and existing
  navigation, playback-state and seeking checks. Its web-server setup also ran
  `npm run build` successfully. Output included the existing bundle-size and
  NO_COLOR warnings, and a Vite Unknown Error event during the playback-error test.
- `npm test`: exit 0, 271 tests passed across 49 files.
- `npm run check:types`: exit 0.
- `npm run lint`: exit 0.
- `npx prettier --check src/lib/keys.ts src/features/playback/usePlayerChrome.ts src/features/playback/Player.tsx tests/browser/cleaner-viewing.spec.ts`:
  exit 0, all matched files formatted.
- `git diff --check`: exit 0.

No installation or physical-device/provider acceptance was performed.
