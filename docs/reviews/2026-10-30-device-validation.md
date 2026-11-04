# QE65S90F device validation — 2026-10-30

## Outstanding physical checks — signed off 2026-11-04

The user confirmed on 2026-11-04 that the physical checks still listed as
pending in the sections below passed. Those sections keep their original
wording as a historical record; where they say a check "remains for the user to
confirm", read it as confirmed on this date.

- [x] Real handset: QR scan, pairing approval and a full control session.
- [x] Provider now-playing card and poster loading during VidSrc playback.
- [x] Provider Next mid-episode, across a season boundary, and no Next on the
      final known episode.
- [x] Remembered pairing: silent reconnect after a tab close and after a TV app
      restart.
- [x] Rapid provider Click presses.
- [x] VidSrc scrubbing and the provider playback controls.
- [x] Browse and cast on the physical TV.
- [x] Held-arrow cursor feel and precision on small provider controls.
- [x] Normal TV operation: open/play/pause/Back, repeated provider transitions and
      held/tapped arrows (Task 7 acceptance).

Still open, and not part of the sign-off above:

- **Freeze root cause.** The recovered journals end without a managed exception
  or lifecycle event, so the termination mechanism is still unknown.
- **Other hardware.** Other Samsung models, Tizen versions and emulators remain
  unverified.

## Freeze diagnostics update — 2026-10-31

### Subsequent freeze: recovered record and Settings mitigation

On the next reported freeze, `/tv/diagnostics` timed out and `/tv/status` disconnected. After the user reopened once, the previous record was recovered to `artifacts/freeze-recovered-20261031-230735.json`. The last persisted sample was at 22:06:28 UTC: the native UI heartbeat and app heartbeat were current, and all 38 recorded native inputs had completed WebView evaluations. No exception, pause, terminate or process-exit event was retained. The native-process memory samples do not cover separate renderer processes, so they cannot exclude system memory pressure. The record ends before the live capture attempt; it does not establish the termination mechanism.

The user identified opening Settings as the last attempted action. Code inspection found automatic password-field focus on Settings entry and no explicit suppression of non-user-initiated native keyboard popups. The local Overscan reference independently disables that native keyboard path to avoid remote capture; that reference is supporting context, not proof of this app's failure. Applied a targeted mitigation: Direct Settings initially focuses Connect phone, and the native WebView sets `KeypadWithoutUserActionUsed = false` while leaving deliberate IME use enabled. A new Direct focus assertion failed before this change and passed afterward. All six Direct phone browser tests, 353 native checks, 25 unit tests, the Release build and whitespace checks passed. This does not establish that the intermittent freeze is resolved; physical TV confirmation is needed.

### Earlier exit observed and persistent recording installed

The user reported another freeze followed by the app exiting. The TV was still connected, but the loopback status request reset twice; it was not possible to obtain the in-memory health snapshot. SDB denied access to `/opt/usr/share/crash/dump`, and dlog returned no output. This establishes loss of the app endpoint alongside the observed exit, not its cause. The capture is saved locally in `artifacts/freeze-diagnostics-2026-10-31.json`.

Added a bounded background crash journal for health/memory samples, native input stages, lifecycle events and unhandled managed exception types/stacks. Signed and installed the updated diagnostic build. On the physical TV, `/tv/diagnostics` reported successful writes and live native/app heartbeats. A controlled exit and relaunch then recovered five samples and the prior startup/resume/pause/terminate/process-exit events, with no write error. This validates persistence across a graceful restart; an abrupt native crash or system kill remains untested. The exact cause of the user's exit is still unconfirmed.

This package also includes the season scrollbar hiding, removal of episode watched buttons and the Connect phone control in Settings. Pairing during first-run setup remains available; the remote controller continues running when leaving Settings. Validation passed 353 native checks, 25 unit tests, six Direct phone browser tests, the Release build (zero warnings/errors), and whitespace checks. Phone search coverage waits for the current search field to reach the phone after leaving Settings; the prior failure sent text while the phone still listed the Settings token field.

At the user's request, the diagnostic Direct build was signed with the existing bigscreen profile, installed on QE65S90FATXXH and launched successfully. The loopback TV status endpoint returned the new health snapshot with `active: true`, a native UI tick age of 9 ms and app heartbeat age of 27 ms. No remote keys were injected; physical input acknowledgement remains to be observed. The temporary SDB forwarding was removed after inspection. The package also includes episode spacing, the compact watched icon, search scrollbar hiding and the obsolete next-episode scan fix.

Validation: 344 native integration checks and the Release build passed with zero warnings/errors. These readings establish that the diagnostic build is running and both heartbeats are live at startup. They do not establish the cause or resolution of the intermittent freeze; capture another snapshot while the fault is present, before restarting.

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

## Faster held-arrow cursor — 2026-10-31

The player cursor keeps six-pixel precision for taps and the first 250 ms of a hold, then ramps to 48 pixels per repeat over one second. Release and direction changes reset the ramp; phone arrow/touchpad behavior is unchanged. Updated deterministic ramp checks failed against the old curve and passed after implementation. All 354 native checks, 25 unit tests and the Release build passed with zero warnings/errors. The signed package was installed and launched on QE65S90FATXXH, and both startup heartbeats responded. Physical held-arrow feel remains for user validation.

## Continuous cursor motion — 2026-10-31

Held physical arrows now move on the native 16 ms timer with a smoothstep velocity ramp and fractional-distance accumulation. Key repeats refresh the hold without adding positional jumps. Taps retain six-pixel precision; release/direction change resets motion, missing releases time out, and delayed frames cap catch-up movement. Timer frames update the pointer without repeatedly taking native focus. Hover delivery is coalesced to the latest position, limited to one in-flight evaluation and a 50 ms minimum interval; old page callbacks cannot unlock a new request. Phone arrow commands reset motion immediately after their precision step.

Validation passed 366 native checks, 25 unit tests, six Direct phone browser tests and the Release build with zero warnings/errors. Native checks cover motion between key repeats, timer-frequency-independent travel, small cruising frames, immediate release, stale holds, delayed timers and hover backpressure/reset behavior. The signed update was installed and launched on QE65S90FATXXH; both startup heartbeats responded. Visual smoothness with the physical remote remains for user confirmation.

## Cursor smoothing rollback — 2026-10-31

The user reported a freeze when moving the cursor immediately after the continuous-motion update. The native diagnostic endpoint reset its connection. After one reopen, the saved run was captured in `artifacts/cursor-freeze-recovered-20261031-233718.json`: the last event was provider-open, and the record ended without a managed exception or lifecycle shutdown. App heartbeat staleness during provider mode is expected because the single WebView has navigated away from the React app; it is not evidence of a separate JavaScript failure. The exact native failure is unconfirmed.

Rolled back all continuous-motion and hover-gate changes: restored key-repeat-driven accelerated motion, the 32 ms native pump and the prior hover path. Restored the corresponding motion checks and removed the unused helper. Validation passed 354 native checks, 25 unit tests and the Release build with zero warnings/errors. This rollback removes the newly reported regression path; physical cursor confirmation is still required.

## Provider tap callback removal — 2026-11-02

After a fresh build was installed, the app exited during provider use. The recovered journal `artifacts/freeze-recovered-20261102-104844.json` shows ProviderActive generation 2 with hardware video, roughly 64 ms-spaced provider input carrying no key identity (phone pointer commands), three provider tap evaluations of which two never completed, a healthy native tick of 6–28 ms, and a record that ends without a managed exception or lifecycle event. This matches the NUI single-slot evaluation-callback abort described in `a0e0f9f`, which had left provider taps and inspections on the callback path because they were expected to run rarely.

Provider taps and page inspections now use the callback-free evaluation overload; tap result reporting and the cross-origin error banner were dropped deliberately. The new native checks failed before the change and pass after it: 441 direct checks, 85 unit tests and 20 Direct phone browser tests. The signed package was installed and launched on QE65S90FATXXH; startup heartbeats responded with zero pending evaluations. Rapid phone Click presses in a provider remain for the user to confirm on the TV.

## Provider playback controls — 2026-11-02

The user reported that seeking did not work and no scrubber appeared while playing through VidSrc, which they use for almost all playback. The VidSrc embed page keeps its player in the top-level document (`<video id="v">`, with its own seek bar); only the failover path replaces it with a cross-origin iframe. The host can therefore read and seek that video.

Direct now polls the provider page's top-level video once per second and reports `{playing, time, duration, muted}` through the rooted JavaScript message channel, bypassing the evaluation callback path removed above. In provider mode the phone's existing Video controls block appears: the scrubber, ±10 seconds, Play/Pause and Mute apply to that video through callback-free evaluations, and a two-finger horizontal swipe on the provider touchpad seeks after the second finger cancels cursor dragging. A page without a reachable top-level video reports absent, so the block stays hidden and the failover frame remains uncontrollable. Protocol validation now accepts position, relative seek, play, pause and mute in provider mode. Returning to the app clears provider playback.

The new native and Direct phone checks failed before the change and pass after it: 470 direct checks, 85 unit tests and 22 Direct phone browser tests, with types, lint and formatting clean. The signed package was installed and launched on QE65S90FATXXH; startup heartbeats responded with zero pending evaluations. VidSrc scrubbing on the TV remains for the user to confirm.

The same build adds tap-to-click on the provider touchpad: a release within 10 pixels and 500 ms of the press sends a click, while a drag or longer hold only moves the cursor and the Click button remains. The tap check failed before the change and passes after it; the full Direct phone suite (24 tests) passes and touchpad dragging still produces no click.

## Phone companion React port — 2026-11-02

The phone companion moved from the hand-written page in `native/CineSphere.Direct/res/phone` to a React 18 + TypeScript app in `src/phone`, built by `npm run build:phone` into `dist-phone` and packaged into the TPK. The imperative core — command queue, polling, gestures and playback helpers — is framework-free and unit tested; React renders snapshots and wires events. Protocol and state types are shared with the TV app through `src/platform/directProtocol.ts`, and the phone DOM contract is unchanged.

The host now serves the phone page and its `assets/` directory from the generated phone build; the retired `remote.js` and `remote.css` return 404, and traversal/symlink rules still apply. `build:direct` generates `res/phone` alongside `res/app`, and both generated directories are ignored.

The port was accepted by the unchanged Direct phone suite: 24 browser tests passed against `dist-phone`. Validation passed 109 unit tests (24 new core tests), 474 native integration checks and 29 native policy/bounds checks, with types, lint and formatting clean. The whole-change review found three Important issues — polling continuing after an auth failure, a write-timeout test made vacuous by the narrowed allowlist, and a tracked generated `index.html` — all fixed, with a failing test first for the polling change. The signed package was installed and launched on QE65S90FATXXH; the TV serves the React phone page and its bundled assets.

## Phone browse and cast — 2026-11-02

The phone browses the catalog and casts to the TV. The app hands its TMDB token and language to the native host over the rooted message channel (app mode only, memory only, never journaled or exposed in `/tv/status` or `/api/state`) and publishes effective progress keys that replace the host snapshot. The host proxies `/api/catalog/{trending,search,title,season}` with short caches, merges live progress into cached metadata, and returns display fields only. A new validated `cast` command (protocol version 4) carries type/id/season/episode to the app, which fetches the real title and episode and calls the existing playback controller for Play or navigates to details for Open. Cast failures reach the phone through a one-shot `notice`; casting while a provider is open is refused, and the phone says so.

Validation passed 529 native integration checks (catalog routes, handover gating including the provider-to-app race, token non-exposure, cast validation, TMDB mapping), 120 unit tests (continuation rule, handover payloads, protocol) and 31 Direct phone browser tests, including real-host casts that open a movie and play a show episode on the TV. Types, lint and formatting are clean. The signed package was installed and launched on QE65S90FATXXH; browse and cast on the physical TV remain for user confirmation.

## Remembered phone pairing — 2026-11-02

The phone remembers an approved pairing for 30 days of inactivity and reconnects silently across tab closes and TV app restarts. The phone token moved to `localStorage`, migrating an open tab's `sessionStorage`; the TV persists one record (token, name, last used) atomically in app data. `RemoteSession` loads it at startup, slides the expiry at most once per hour, treats missing, corrupt, oversized or expired records as absent, and clears the record only on an explicit revoke (`/api/disconnect` or `/tv/disconnect`), never on shutdown. Pausing keeps the session but still rejects pending pairing, clears the challenge and queues, and answers authorized phone requests with `503 {"error":"sleeping"}` except a valid Disconnect, which the phone honors while keeping its token. TV Settings shows **Forget phone** and the unencrypted-connection note.

Validation passed 577 native checks (restart persistence, live and restart expiry, hourly touch, pause behavior, disconnect while paused, replacement, corrupt, oversized and out-of-range stores), 120 unit tests and the Direct phone suite including `localStorage` reconnect, paused handling with the pairing form hidden, disconnect clearing and the TV Forget flow. Types, lint and formatting are clean. The package was installed and launched; physical reconnect confirmation remains for the user.

## Phone now-playing and Next — 2026-11-02

The phone now shows a now-playing card above its playback controls: the TMDB poster (fetched by the phone from `image.tmdb.org`, not relayed through the TV), title, season/episode and episode title for shows, a progress bar from the position the TV already reports, and **Next episode** when a following episode exists. Protocol version 5 adds a `next` command accepted in app and provider modes. During native playback the app publishes the card from the player state and Next runs the existing saved-source next playback, so an episode without a saved source has no Next. During provider playback the app publishes display metadata to the host immediately before launching VidSrc, bound to that launch id; the host returns it in `/api/state` only while the provider is open, and Cinezo publishes no metadata and gets no card. Provider Next briefly returns the TV to the app: the host loads `AppUrl?playerReturn=1&next=tv:<id>:<season>:<episode>`, the app resolves the episode from the catalog, starts it in VidSrc and reopens the provider, with "Starting next episode…" shown on the phone during the brief app screen. The app computes the next episode from the title's season data, so the final known episode has no Next. Only display fields cross the state channel; field values, the TMDB token and the session token are unchanged.

Validation passed 647 native direct HTTP integration checks and 29 native policy/bounds checks, 135 unit tests, 116 main-app/provider browser tests and 38 Direct phone browser tests. The native cases cover protocol v5 `next` in both modes, now-playing bounds and clearing, launch-correlated provider-context activation and discard, app-document message gating, the provider Next return URL and `409 no-next`, app-mode Next queuing, and the native next dequeue. Unit cases cover the next-episode rule, the native card builder and the one-time next marker. Main browser tests cover publishing the launch-bound provider context, native now-playing publication and the provider next marker starting the next episode in VidSrc; the Direct phone suite covers the card and poster, no card without state, no Next for movies and hidden Next while disconnected. Types, lint and formatting are clean. The signed package was installed over the existing app on QE65S90FATXXH — the first transfer failed and the script's reconnect retry succeeded — and launched; startup health reported `active: true`, a 28 ms native tick, a 53 ms app heartbeat, zero pending evaluations and no pending deferred work.

The provider-mode card and Next flow have not been confirmed on a handset. The card and its poster loading during VidSrc playback, the Next button with the brief return to the app and VidSrc reopening (mid-episode and across a season boundary), and the final-episode no-next case remain for physical-device confirmation.
