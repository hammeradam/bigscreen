> Superseded on 2026-11-14 for visual design by the [Material loader implementation](2026-11-14-material-loader.md). Historical verification below applies to the earlier outline version.

# Morphing video loader — 2026-11-13

Implemented for the native “Loading video…” provider cover and its injected web
fallback. T3 reference inspected locally in the installed application and
`~/.t3/runtime/versions/0.1.5/client/assets/MorphIcon-CFs9N1GU.js`.
That component samples outlines to 64 points and interpolates corresponding
points with a spring, using rounded strokes. Its smooth preset is k=170,c=26.
The exact T3 loading indicator's shape sequence was not located; this adaptation
uses circle → diamond → triangle → square, with a near-critically damped
response at the same stiffness/damping scale and a continuous 4.8-second loop.
No animation library or downloaded assets were added.

Native geometry is precomputed. A small NUI CanvasView draws the white outline
above the existing label; its timer runs only while the cover is visible and
stops on app pause, cover removal and disposal. The black native cover stays
above the provider WebView and hardware video surface. The injected cover uses
the same geometry and response, stops scheduling when removed and keeps a
static circle for the browser reduced-motion preference. Native animation does
not currently consume that browser preference.

Verification (all exit 0):

- `.local/dotnet6/dotnet build native/CineSphere.Direct/CineSphere.Direct.csproj -c Release --no-restore`: build succeeded, 0 warnings, 0 errors.
- `npm run test:native`: 1007 direct HTTP integration checks and 37 native policy/bounds checks passed. Existing CS8602 warning in `Host/NetworkDeviceControls.cs:93` remains.
- `npx playwright test tests/browser/stream-capture-script.spec.ts`: 9 passed, including changing outline, repeated cover injection, mute/removal behavior and static reduced motion. Its web server also completed the production build; existing chunk-size warning remains.
- `npx prettier --check tests/browser/stream-capture-script.spec.ts`: all matched files formatted.
- `git diff --check`: no whitespace errors.

Native tests cover finite, in-bounds geometry through multiple loops and
continuity at every shape boundary and loop seam.

Physical TV appearance and provider handoff require explicit user sign-off.
No TV deployment or physical/provider acceptance is claimed. Existing unrelated
workspace changes were preserved.
