# Artwork behind the loading animation — 2026-11-15

Implemented the requested movie/series artwork background for both the native
provider cover and its injected SVG fallback. Landscape backdrop at TMDB w1280
is preferred; titles without one use their poster at w780. Missing or failed
images leave the original black cover and functioning loading animation.

The image fills the screen with a centered crop and 60% opacity. A black
vertical gradient grows from 25% at the top, through 60% behind the centered
loader, to 96% at the bottom. A soft dark vignette quiets the edges. The white
animation/text stay above all decorative layers; a bright-white image still
has strong foreground contrast. No image animation or blur runs alongside the
morphing loader. Desktop visual inspection used the existing TMDB catalog
fixture backdrop at 1920×1080; capture: `artifacts/loading-artwork/cover.png`.

Artwork is part of the launch-scoped provider context. Activation returns only
the context matching the provider being opened, so stale context cannot caption
a new title. A same-launch late message can refresh an already-visible cover.
Artwork survives stream handoff while the app boots and is cleared when the
cover is dismissed. Native image views are replaced on title changes to prevent
a cached old texture flashing; a resource-ready callback reveals only the
current, successfully loaded image. Loading never blocks playback. The web
fallback replaces its decorative image without duplicating/restarting the SVG
and removes broken images. Both paths retain existing cover timing and Back.

## Verification

- Red: `npx vitest run tests/phone-handover.test.ts` exited 1, with the new artwork
  selection test failing because the old context omitted artwork (12 passed).
- `npm test`: exit 0, 274 tests across 49 files passed, including landscape,
  poster and missing-art selection.
- `npm run test:native`: exit 0, 1084 direct HTTP integration checks and 37
  native policy/bounds checks. Tests cover matching/mismatched launch artwork,
  changing a visible cover, shared native/web art and clearing on dismissal.
  Existing CS8602 in NetworkDeviceControls.cs:93 remains in the test build.
- `.local/dotnet6/dotnet build native/CineSphere.Direct/CineSphere.Direct.csproj -c Release --no-restore`:
  exit 0, 0 warnings/errors.
- `npx playwright test tests/browser/stream-capture-script.spec.ts --output artifacts/loading-artwork-tests`:
  exit 0, 10 passed. Covers image replacement/failure/untrusted URL rejection,
  gradient layering and original cover, mute, removal and reduced-motion cases.
  Initial run with the default output directory had 9 passes and one teardown
  ENOENT for a missing Playwright trace network file; an isolated artifact
  directory rerun passed all 10. Existing build/chunk-size and color-env warnings
  remain.
- `npx eslint src/features/phone/handover.ts tests/phone-handover.test.ts tests/browser/stream-capture-script.spec.ts --max-warnings 0`:
  exit 0.
- `npx prettier --check src/features/phone/handover.ts tests/phone-handover.test.ts tests/browser/stream-capture-script.spec.ts`:
  exit 0.
- `unzip -l native/CineSphere.Direct/bin/Release/net6.0-tizen8.0/org.cinesphere.direct-0.1.0.tpk res/loading-shade.svg`:
  exit 0, confirms the native gradient asset is bundled (717 bytes).
- `git diff --check`: exit 0.

Focused independent review found no actionable issues. No TV was contacted or
installed. Native image decoding, gradient appearance, performance and real
provider handoff remain physical acceptance work in backlog item 17 and require
explicit user sign-off. Existing unrelated workspace edits were preserved.
