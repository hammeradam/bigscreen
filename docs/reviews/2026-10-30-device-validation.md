# QE65S90F device validation — 2026-10-30

Device: Samsung QE65S90FATXXH, SDB platform Tizen 9.0, armv7/32-bit. CineSphere Direct was signed with the configured bigscreen certificate, installed and launched successfully. Existing WGT profile/data were not replaced. The separate Direct profile persisted across updates.

## Verified on the physical TV

- Local phone page responds over the LAN on port 9376.
- Unauthenticated commands/state access return 401.
- Pairing stays pending until approved; approval and a short test session were exercised through the developer loopback tunnel. That session was disconnected afterward.
- LAN Enter reached the real React UI and opened connection setup; LAN Back returned to welcome.
- User confirmed CineSphere's movie home screen renders.
- User confirmed VidSrc player interface and cursor movement, then cursor controls working.
- User confirmed video picture after the final single-WebView/hardware-output change, followed by working pause/resume and Back returning to CineSphere without closing the app.

This does not establish every provider, codec, DRM path or nested-frame control. Real-phone QR scanning and a full handset session remain to be checked independently of desktop/tunnel tests.

## Fixes established during testing

The original DALi touch-point path reported successful submission but did not operate the controls on this TV. Direct now uses its native WebView evaluation API to hit-test and select controls in the provider's top-level document and accessible same-origin frames. Pointer movement delivers hover events to reveal player controls. This does not simulate trusted input or bypass cross-origin frame restrictions: inaccessible frames produce an explicit message.

Two concurrently managed NUI WebViews were replaced with one view reused for CineSphere and provider content. The initial single-view version returned to CineSphere's home screen. The later title-return fix restores the playing title’s details and selected season through one-shot app-origin session storage. IndexedDB data remain intact; prior search/browse history is not restored across the native page reload.

The software/in-page path produced sound and advancing media time without a picture. Hardware video output is enabled outside the page-load callback, after an initial load, and the provider is reloaded once to create its media pipeline with that setting. Applying hardware output with the previous dual-view arrangement did not resolve the picture and the app disappeared; that arrangement was removed. The final single-view build was visually confirmed working by the user.

The app reports load errors and bounded provider-page/video/input diagnostics through the existing loopback-only TV status endpoint. No debugger port was opened, no TLS checks were bypassed, and no root privileges were used. A temporary alternative-engine probe failed to stay running and was uninstalled; its exploratory files remain ignored locally rather than shipped.

## Verification

Native Release build and 317 HTTP checks pass. Provider input browser tests cover hit testing, explicit nested cross-origin refusal, mousemove delivery, coordinate-bearing seek clicks, range input/change events and single checkbox activation. Device observation remains the evidence for rendered video and physical remote behavior; DOM media time alone was insufficient.

Final regression run: 25 unit tests, 76 main-app/provider browser tests and 6 direct-phone browser tests passed; the Release build had zero warnings/errors and `git diff --check` passed. The packaged cursor resource was checked byte-for-byte against the tested source before personal signing and installation.

## Follow-up: missing navigation focus

The user reported missing focus rings and broken navigation in both Movies/TV Shows and film details. On-device key diagnostics reproduced an active DOM control with `document.hasFocus() === false` and `activeElement.matches(':focus') === false`. JavaScript selection alone did not give the native WebView keyboard focus, so CSS focus styles were absent.

Direct now makes the shared WebView focusable and explicitly assigns NUI focus at startup, before forwarding app navigation keys and when returning from the provider cursor. The same device assertion then passed with both values true. The user confirmed visible, moving focus in both affected screens. Bounded control-ID/focus diagnostics remain available through the existing loopback-only TV status endpoint; text-field values are not collected.

The signed fix was installed and launched on the TV. The native Release build and 317 HTTP checks passed; regression runs passed 25 unit tests, 76 main-app/provider browser tests and 6 direct-phone browser tests. Desktop tests do not model NUI focus ownership; the physical-TV before/after assertion and user confirmation validate this repair.

### Native outer highlight

Assigning native focus also exposed NUI's default blue highlight around the entire WebView. Switching to cursor mode moved that highlight to the cursor, which explained why the outer ring disappeared there. Direct now supplies an invisible, non-interactive `FocusManager.FocusIndicator`, retaining native focus and the DOM control rings. The Release build and 317 HTTP checks passed; the signed update was installed and launched. TV diagnostics still reported document focus and a matching `:focus` control. The user confirmed the outer blue outline was gone and normal control rings still moved correctly.

## Cursor precision update

Arrow taps now move six pixels instead of 24. A held physical arrow accelerates by two pixels per repeat every 300 milliseconds, capped at 18. Release, direction change, click, pause and player transitions reset acceleration. Phone arrow commands always use precision steps; touchpad displacement is unchanged. Ten deterministic motion checks failed against the former fixed-step behavior and passed after implementation. The Release build passed with zero warnings/errors and 334 native checks passed (317 HTTP, 7 idle and 10 motion). Review found no issues. The signed update was installed and launched; subjective precision on small provider controls remains for user feedback.

## Player Back destination

Before launching the native provider, Direct records the playing title and episode season in app-origin session storage. Native Back reloads the app with a one-shot return marker; startup consumes the record, removes the marker and opens that title’s details. Shows retain the selected season. Normal startup/reload opens Home. Stored metadata is validated and optional catalog fields are refetched, preventing damaged local records from breaking rendering.

Four browser regressions verify movie and show return across a provider-origin navigation, selected season, no automatic playback relaunch, one-shot consumption, missing-context fallback and malformed optional metadata. The first cases failed against the former Home return; review exposed the malformed-metadata case, which also failed before its repair. Final runs passed 25 unit tests, 83 main/provider browser tests, 6 direct-phone browser tests and 334 native checks. Release packaging had zero warnings/errors; review and whitespace checks passed. The signed update was installed and launched. The user confirmed on the physical TV that Back returns to the correct title’s details page.
