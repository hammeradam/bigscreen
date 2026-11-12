# VidSrc quality implementation

User authorized implementation on 2026-11-08 after the live quality investigation.
Status: implementation, independent review and automated verification complete.
Installation and physical TV/provider acceptance remain in backlog item 11.

The existing capture transfers one media playlist. Probe the provider's existing
server menu within a bounded budget, compare supported master renditions by
pixel dimensions then bitrate, and keep all supported renditions of the best
server. Retain single-playlist fallback when no server menu/master is available.
Transfer only bounded unencrypted MPEG-TS VOD playlists, using the existing
generation/launch-bound bridge. No privileged host fetches or persistent URLs.
The app validates the bundle and reconstructs a master with session-only blob
URLs. Hls.js retains Auto adaptation; all created blobs are revoked on teardown.
Subtitle capture runs after restoring the selected provider server.

Alternatives considered: hard-code VNR (less startup work, title-dependent), or
compare supported servers (chosen implementation judgment, allows title-specific
selection). A same-origin proxy, external providers and a quality menu are outside
this change. Resolution/bitrate are selection signals, not picture-quality proof.

Implementation sequence: first add regression tests for server comparison,
rendition preservation, invalid bundles and native delivery; run them red.
Then implement capture and bridge validation, reconstruct the adaptive source,
and run the focused tests green. Finish with the repository's `npm run check`,
diff review and updated evidence here and in the backlog. No TV/provider
acceptance is marked passed without user sign-off.

Evidence so far: `npx vitest run tests/stream-handoff.test.ts` first failed on
the two missing quality-bundle operations, then passed six tests. The capture
comparison regression first returned low-480.ts instead of high-1080.ts; it
passed after implementation. `npm run test:native` first rejected the invalid
dimensions assertion against the old host, then passed 904 HTTP integration and
29 policy checks with bundle validation/delivery implemented. Focused browser
tests also prove the app requests hd.ts from a captured variant rather than
1.ts from its fallback media playlist.

Independent review found one source-attribution bug: historic high-server
requests could be captured while restoration used the currently selected low
server. The added historic-resource regression failed on restored server `low`
instead of `high`. Initial master selection is now bound to the captured media
address; probes use resource-entry positions so repeated/cached URLs count.
This regression passed after correction. No other actionable review finding.
Final focused verification: `npx vitest run tests/stream-handoff.test.ts`
passed six tests; `npx playwright test tests/browser/stream-capture-script.spec.ts
tests/browser/stream-handoff.spec.ts tests/browser/stream-subtitles.spec.ts`
passed 11 tests, including superseding capture during probing without an old
handoff or server restoration. Bundle checks also cover aggregate size limits,
untrusted bases, invalid metadata, preserved video range and complete blob cleanup.

The first `npm run check` passed 225 unit and 161 browser tests, but its Direct
suite failed `hides next when the phone disconnects` during trace-file cleanup
with ENOENT. A separately launched focused Playwright run shared `test-results`
and removed that run's artifacts. Final verification runs sequentially to avoid
that collision; no product change is inferred from the cleanup failure.

Final sequential `npm run check` exited 0: type checking, lint, formatting,
TV/web and phone builds passed; 225 unit tests, 162 browser tests, 58 Direct-host
tests, 904 HTTP integration checks and 29 native policy/bounds checks passed.
`git diff --check` exited 0. Existing build chunk-size and NO_COLOR/FORCE_COLOR
warnings do not fail the checks. The installed TV build was not changed, and no
physical acceptance was claimed. Final diff review confirmed session-only
renditions, bounded capture and bridge payloads, URL validation and blob cleanup.
