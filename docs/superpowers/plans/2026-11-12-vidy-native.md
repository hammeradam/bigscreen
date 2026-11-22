# Vidy Native Playback Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking. The single ordered list of open work is [the backlog](../../backlog.md); this plan expands item 15, not a competing backlog.

**Goal:** Add Vidy native fMP4 HLS playback with subtitles, resume and an explicit web fallback.

**Architecture:** Add a dedicated generation-bound Vidy capture script and a native HLS registration/relay. Transfer an opaque local HLS URL into the existing player; preserve Vidy identity and keep VidSrc/DASH paths separate.

**Tech Stack:** React/TypeScript, bundled hls.js 1.4.12, C# Direct host, Vitest, Playwright and existing native test harnesses. No new dependencies.

**Spec:** [Approved design](../specs/2026-11-12-vidy-native-design.md), approved by the user on 2026-11-12.

## Global Constraints

- Playback investigations must start muted; close investigation tabs afterward.
- Prove independent playlist/init/fragment access, picture decoding and seeking before production capture. No private API signing reconstruction or cookie forwarding.
- First native scope: unencrypted finite muxed fMP4 HLS VOD. Reject keys, live, byte ranges, external media groups and unknown URI directives.
- At most eight renditions, one MB per playlist, four MB aggregate playlists, 20,000 fragments total and 24-hour duration.
- Initial relay hosts: moon.goldenkite.top, limesail.top and olivewave.top; HTTPS port 443 and observed /vd/ resources only. Validate every redirect and connected public IP.
- Four concurrent requests; 16 MB per init/media response; 10-second connect and 30-second resource deadlines; one-hour absolute expiry; one current Vidy bundle.
- Use existing trusted-app route authorization. Never persist upstream URLs/headers/session material or emit them in logs.
- Subtitle limits: 64 tracks, 256 KB each, four MB total, 12-second budget. Start Off; subtitle failures do not block picture.
- No installed-TV/default-provider change, no TV launch, no acceptance claims without explicit user sign-off.
- Existing uncommitted VidLink/diagnostic work belongs to the current workspace. Preserve it. Before creating isolation or committing, inspect git/worktree state and the using-git-worktrees skill; do not drop uncommitted dependencies or include unrelated changes in commits.

## Review Focus

- Old resource history from another server/title must not become the current captured source (Task 3).
- A valid init URL paired with malicious/redirected segment URLs must fail closed (Task 2).
- Fallback immediately reopening capture must not create a loop (Tasks 4–5).
- A playable audio timeline with no decoded video must time out as failure (Task 5).
- Late callbacks after replacement/release must not overwrite progress or revive an expired relay (Tasks 2–5).

## File responsibilities

- New `native/CineSphere.Direct/Host/VidyHlsRelay.cs`: bounded HLS parsing, registration, opaque resource mapping, validated upstream transport and cancellation/expiry.
- New `native/CineSphere.Direct/Host/VidyCapture.cs`: observe current Vidy HLS/resources, capture supported playlists and WebVTT with generation/deadline bounds.
- Existing `HostController.cs`, `RemoteServer.cs`, `Program.cs`: wire capture, trusted relay routes, claim/release and disposal.
- Existing `PlaybackDiagnostics.cs`: native-derived Vidy provider and fMP4 HLS transport attribution.
- Existing `src/lib/providers.ts`, `cursorPlayer.ts`, `src/types.ts`, `src/data/{schemas,library}.ts`, `src/phone/core/catalog.ts`, settings/setup and provider components: Vidy selection, URL/resume and persisted identity.
- Existing `streamReturn.ts`, `store.ts`, `session.ts`, `src/lib/streamHandoff.ts`, `useStreamPlayback.ts`, controls/modals and next/video hooks: strict opaque handoff validation, hls.js relay loading, controls/fallback and lifecycle.
- New native/TS/browser cases named below; existing provider/handoff tests retain regression coverage.

### Task 1: Prove access and standalone decoding

**Files:** Temporary bounded Node/Playwright probe outside product code; sanitized findings in `docs/reviews/2026-11-12-vidy-native.md`.

**Interfaces:** Consumes ordinary Vidy embed requests. Produces a sanitized access matrix, demonstrated required headers and a confirmed selected stream profile; no URLs/cookies in the report.

- [x] Open a fresh Vidy session with an initialization script muting video before play. Observe actual requests for Dune 693134 and an episode; do not invent signed API routes. Bound collection to 90 seconds and individual requests to 30 seconds.
- [x] Fetch the observed playlist/init/first fragments outside the provider with no headers, Referer only, Origin only and both, using no cookies. Record status/byte counts only; validate URLs before native-style fetches.
- [x] Close the provider and load the supported sample through a temporary fixed-header test relay in a fresh origin, using the existing bundled hls.js. Assert dimensions greater than zero, frame counter growth, and seeking to 20 seconds followed by advancing playback. Keep video muted.
- [x] Exercise observed Hungarian WebVTT and, when offered, the 2160p sample. Record actual decoded dimensions; distinguish source metadata from decoding.
- [x] Run `node --check <probe-path>` and `node <probe-path>`; expected exit 0 with decoded-picture/seek evidence. If proven access requires cookies or another mechanism outside the spec, stop native work, record the limitation and return to the user before expanding scope. Do not mark this task complete without the required evidence.

### Task 2: Bounded native fMP4 HLS relay

**Files:** Create `Host/VidyHlsRelay.cs`, `native/direct-tests/VidyHlsRelayCases.cs`; modify native test registration/project includes as needed.

**Interfaces:** `VidyHlsRelay.Register(string manifest, string baseUrl, string launchId)` returns `VidyHlsRegistration(string Path)`; registration preserves one selected rendition. `TryReadAsync(string path, CancellationToken cancel)` returns a bounded `VidyHlsResponse(int Status, string ContentType, byte[] Body)` or null for unknown route; `Clear()`/`Dispose()` cancel all resources. Constructor accepts a clock and test HTTP handler, following DashRelay's pattern. Routes use `/tv/vidy/<32-hex-token>/manifest.m3u8` and opaque numeric resource IDs.

- [x] Write native tests asserting MAP and media URI rewriting, bytes preserved, supported tags retained, all upstream resources registered, and no client-supplied upstream address.
- [x] Add rejection cases for keys/live/byterange/MEDIA/unknown URI tags, duplicate or changing maps, malformed attributes, bounds, malicious host/path/credentials/IP, redirected local resource and non-public DNS. Test cancel/replacement/expiry while requests are active and the 16 MB response ceiling.
- [x] Run `npm run test:native`; expected failure from missing Vidy relay behavior, not unrelated setup errors. Capture the exact failing names in the implementation record.
- [x] Implement the declared API and limits from Global Constraints. Reuse public-address validation only if doing so preserves VidLink behavior. Pin only Task 1's demonstrated provider headers; never accept headers from callers. Return no partial bundle if registration fails.
- [x] Run `npm run test:native`; expected exit 0, all native suites passed. Record RED→GREEN evidence and update backlog/plan progress in the same change. Commit only task-owned changes if they can be isolated from existing workspace changes; otherwise record why commits await coherent integration.

### Task 3: Vidy capture, native routing and claim lifecycle

**Files:** Create `Host/VidyCapture.cs`, `tests/browser/vidy-capture.spec.ts`, `native/direct-tests/VidyCaptureCases.cs`; modify `HostController.cs`, `RemoteServer.cs`, `Program.cs`, `native/shared/CursorPolicy.cs`, diagnostics and native test registration.

**Interfaces:** Script emits `{kind:'vidy-hls-capture',generation,base,manifest}` and existing bounded `stream-subtitle` events. Native claim emits `{launchId,provider:'vidy',transport:'hls-fmp4',hls:{url},subtitles}` with opaque localhost route. Generation/document/launch checks precede registration; trusted claim/release are unchanged in semantics. Host and server share one `VidyHlsRelay` instance.

- [x] Write browser capture cases for an actually observed allowed media URL, subtitle handoff, unsupported manifests, duplicate execution, expired generation, old server history and missing subtitles. No test should require hitting a live provider.
- [x] Write native cases rejecting wrong document/generation/provider, unauthorized relay requests and late capture after replacement. Assert claimed provider/transport, opaque route, release/expiry and final diagnostics; prove the fallback path does not recapture indefinitely.
- [x] Run `npx playwright test tests/browser/vidy-capture.spec.ts` and `npm run test:native`; expected failures identifying absent Vidy behavior.
- [x] Implement capture with bounded streaming reads and deadline cancellation. Observe resource entries after a bounded highest-quality selection and require a changed ready video source; preserve the actual selected rendition without guessing neighboring URLs or inventing master metadata. Capture observed subtitle URLs only. Wire trusted routes and lifecycle release, provider policy and diagnostics.
- [x] Run those focused commands again; expected exit 0. Record selected-rendition scope explicitly. Keep 4K offered by the provider accessible; native automatic/adaptive 4K is not claimed unless separately demonstrated. Update progress/evidence.

### Task 4: Provider selection, URL/resume and identity

**Files:** Modify provider/settings/setup/storage/phone files in File responsibilities plus `src/features/playback/{ExternalPlayer,EmbeddedPlayer,BrowserPreviewWebPlayer,DirectCursorPlayer,webPlayerProps,streamReturn,store,session}.tsx` or `.ts` as appropriate. Add cases to `tests/providers.test.ts`, `tests/browser/providers.spec.ts`, and native cursor policy tests.

**Interfaces:** Extend provider unions with `'vidy'`; `webProviderUrl` accepts Vidy and maps `startAt/restart` to `progress`. `rememberStreamTarget` and `startCaptured` preserve Vidy identity. Source gains session-only `hls?: {url:string}` and `captureProvider:'vidy'` support. `prepareVidyHlsStream(value:unknown):{url:string}` accepts only exact `/tv/vidy/<token>/manifest.m3u8` URLs on `http://127.0.0.1:9376` without queries/fragments/credentials.

- [x] Write assertions for Vidy movie/episode URLs, integer resume/start-over, invalid identifiers, preferences/history round-trip and phone launch identity. Add handoff cases for mismatched provider/transport/launch and malformed relay URLs.
- [x] Run `npm test -- tests/providers.test.ts tests/vidy-handoff.test.ts` after creating the latter; expected failed assertions for missing Vidy mapping/validation. Run focused provider browser cases and native policy cases for missing selection/allowlist behavior.
- [x] Add Vidy across those paths, leaving existing default unchanged. Recognize hls-fmp4 separately from VidSrc HLS and VidLink DASH. Scope one-shot capture skip to the correct target/provider and retain Vidy in resume/Next/fallback.
- [x] Run focused tests plus `npm run check:types`; expected exit 0. Record evidence and update progress.

### Task 5: Relay HLS player, subtitles and controls

**Files:** Modify `src/features/playback/{useStreamPlayback,Player,PlayerModals,PlayerControls,useVideoPlayback,useNextPlayback,useCapturedSubtitles}.ts[x]`, `src/lib/streamHandoff.ts`; add `tests/browser/vidy-handoff.spec.ts`, extend unit/error cases.

**Interfaces:** `useStreamPlayback` receives optional Vidy `hls:{url}` and provider identity, preserving current DASH/playlist inputs. Local HLS loading sends `X-CineSphere-TV:1` only within the active registration prefix. Use the standard fMP4 loader; never apply `stripStreamPrefix` to Vidy data. All failures offer provider-aware Retry/Open Vidy actions.

- [x] Write browser tests for authorized manifest/init/media loading, fragment byte preservation, controls/seeking, subtitle Off/selection, resume/Next and one-shot web fallback. Add zero-frame/audio-only startup timeout and late callbacks after teardown.
- [x] Run `npx playwright test tests/browser/vidy-handoff.spec.ts`; expected failures for missing relay/player behavior. Use real media fixtures where decoding is asserted, not dimensions mocked into a video element.
- [x] Implement hls.js loading, startup/picture failure handling, provider-aware messages and source release. Keep all captured fields session-only and logs sanitized. Subtitle errors remain nonfatal.
- [x] Run focused browser/unit/native suites; expected exit 0. Record RED→GREEN evidence and current limitations.

### Task 6: Integration verification and review

**Files:** Update `docs/providers.md`, `docs/reviews/2026-11-12-vidy-native.md`, this plan and `docs/backlog.md`.

**Interfaces:** Deliver coherent software and exact verification evidence; physical TV/provider acceptance remains open.

- [x] Run `npm run check`, `npm run build:direct`, and `git diff --check`; expected exit 0. Record actual suite counts and any environmental failures, never infer acceptance from successful build.
- [x] Exercise the production capture/relay path with one real movie and episode, keeping probes muted. Confirm sanitized Vidy/fMP4 attribution, claimed resource access, actual decoded picture/seek evidence where the environment permits, and fallback for unsupported sources. Do not install/launch on TV.
- [x] Request one fresh whole-change code review against the approved spec, this plan, Review Focus and task evidence. Review only this integration plus its interactions with existing uncommitted changes; do not accidentally characterize all existing changes as this task's work.
- [x] Reproduce material findings with failing tests, fix them and rerun affected/full checks as justified. Record rulings and deferred minors explicitly.
- [x] Mark implemented items complete with evidence, move finished integration work out of the backlog and retain an ordered physical-acceptance item. Report exact commands/results, build/install status and any remaining limits. Commit only coherent authorized changes without folding in unrelated work.

## Planning verification

Self-review mapped every design section to Tasks 1–6; selected-rendition support is an explicit design-permitted baseline, not invented adaptive metadata. Provider/transport/payload names and relay route match across tasks. Five review-focus risks each have owning tests. This section records the pre-implementation planning review; execution evidence follows. Design approval alone did not certify access or device checks.

## Execution evidence — 2026-11-12

Tasks 1–5 implemented and verified; see the [implementation record](../../reviews/2026-11-12-vidy-native.md) for commands/results and RED→GREEN regressions. Task 6 verification, review fixes and packaging are complete. The approved inline method was used, with one independent review and a test-verified fix pass.

Rulings: preserve existing dirty-workspace dependencies on a new feature branch, without mixed commits; highest offered rendition selection is a design-permitted builder choice, now required to establish fresh source ownership; inert observed ALLOW-CACHE is explicitly supported. No adaptive master, extra transport or device acceptance was inferred. Physical checks stay open in backlog item15 after software delivery.

## Completion evidence — 2026-11-12

`npm run check` exited0:247unit,176browser,58Direct,1003HTTP,37policy; types,
lint, formatting and builds passed. The five strengthened capture regressions
passed separately. `npm run build:direct` exited0 with zero Tizen warnings/errors
and produced the development TPK; `git diff --check` and doc-link assertions
passed. All implementation steps are complete. No TV install/launch or
physical/provider acceptance was performed; remaining acceptance is backlog15.
The one independent review's three material findings were fixed RED→GREEN.
Mixed workspace changes were intentionally left uncommitted as recorded above.

## Install-only deployment — 2026-11-13

A later user request authorized building and installing the current tree on the
TV without launching it. `npm run build:direct` exited 0 (1003 Direct HTTP
checks; app build zero warnings/errors; the known Direct test-project nullable
warning remains). The clean-tree build is commit `3f62311`, build
`91896f73b1f4db1f`. It was signed with the `bigscreen` profile and installed
on QE65S90FATXXH with `tizen install` (exit 0); the app was not launched.
Physical/provider acceptance remains open in backlog item 15.

## Local main merge — complete, 2026-11-12

User authorized the local merge. The integration plus required provider and
diagnostic prerequisites were committed as `524b9c4` and fast-forwarded
onto main. Fresh `npm run check` on the exact integration tree exited0
(247unit,176browser,58Direct,1003HTTP,37policy); post-merge `npm test` exited0
with247passed. All five unrelated seek-preview/UI files were restored with
matching SHA-256 hashes and left uncommitted. No remote, push or TV operation.
The completed merge was removed from the open backlog; device acceptance stays15.
