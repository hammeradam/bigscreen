# Native cursor companion

> Superseded 2026-11-01: the legacy companion was removed. CineSphere Direct owns provider cursor controls on the QE65S90F.

User requests usable arrow-driven player controls without provider cooperation. A web overlay cannot click a cross-origin iframe. Build a separate Tizen 9+ NUI companion (matching the configured 2025 QE65S90F target) and explicitly launch it with a provider URL via grouped ApplicationControl. The web app remains a .wgt and keeps credentials/progress; only the public video page URL crosses the app boundary.

Native window owns remote input, draws a pointer over a WebView, clamps movement to visible content, feeds a native tap on OK, and returns via app-control reply/Exit on Back. Stop playback by navigating blank on pause; require Play to reload. Use only validated HTTPS VidSrc/Cinezo title/episode URLs at launch. Private DALi touch APIs are best-effort, report failures, and need hardware validation. No provider cooperation, page-script click simulation, local proxy or security-setting changes.

Native touch/timer code is adapted from MIT-licensed Apps2Samsung/Overscan, with attribution and license retained. Install compiler/workload only into ignored .local. Build a separate package; default development signature is not a retail-TV signature. No TV is connected, so do not claim real playback or cursor clicks work until checked on hardware. Do not sign with the user's certificate or install without the requested target being connected.

Tasks: native app and package; explicit web launcher with missing-companion handling; host tests for validation/movement and browser tests for app-control success/failure; build and check both projects; review and document device acceptance.

Local implementation complete: NUI companion, native DALi tap path, pre-dispatch native window key interception (leaving Home/Exit unhandled), repeated-OK latch, web launch button, grouped launch/reply, missing-companion errors and build/setup documentation. Independent read-only review caught repeated clicks on held OK; fixed and covered by host checks. Packaged icon and upstream MIT license are included.

Validation: 29 native host policy/bounds/key checks, companion Release build (0 warnings/errors) and default-development-signed TPK; 25 JS unit tests, production WGT-source build and 70 browser tests passed. After adding app-control reply callbacks, all three launch/error browser tests passed again. Final SDB inventory has no connected devices. No retail signing or installation performed. Native taps, platform focus ordering and caller return remain unverified until the target TV is connected.
