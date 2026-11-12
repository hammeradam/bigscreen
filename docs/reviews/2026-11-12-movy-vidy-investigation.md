# Movy / Vidy source feasibility — 2026-11-12

Follow-up: the user authorized the [native integration](2026-11-12-vidy-native.md).
The findings below preserve the original investigation stage.

Investigation complete. **Vidy is a practical provider candidate; native direct
handoff requires implementation.** Live desktop browser observations established
decoded 1080p and 2160p picture on a movie and 1080p on one TV episode. They do
not certify physical TV/provider acceptance or catalog-wide quality. No runtime
code, dependencies, installed package or TV session changed.

## Public integration contract

[Movy](https://www.movy.sx/) links its API footer to
[Vidy's official documentation](https://www.vidy.st/). The documented interface
is an embed player, not a stable direct-stream JSON resolver:

- Movie: `https://www.vidy.st/movie/{tmdbId}`.
- Episode: `https://www.vidy.st/tv/{tmdbId}/{season}/{episode}`.
- Resume uses `progress=<seconds>` rather than our current `startAt` parameter.
- `autoplay=true`, accent color and episode controls are documented options.
- Parent messages include playback events, position/duration and serialized
  media history. Production handling must validate origin, sender and payload.
- The iframe guidance delegates autoplay/fullscreen across redirect origins.

Opening Dune on Movy and choosing Play produced the same Miami server/quality
choices and the same API/media host family as the Vidy embed. Movy played an
accessible top-level video; it was not simply an observed Vidy iframe URL.
The practical recommendation is to use the published Vidy embed contract
instead of depending on Movy's catalog UI or reproducing private API signing.

## Live observations

Using T3 preview automation on 2026-11-12 around 22:14 UTC:

- Dune: Part Two, TMDB 693134, Vidy Miami default: 1920×1080,
  readyState 4, time 3.663 s and 86 total video frames. A later read showed
  18.714 s and 447 frames. Thus the resolution was decoded video evidence,
  not just the menu label or source metadata.
- Selecting its offered 2160p button yielded 3840×2160, time 11.183 s,
  267 frames. This establishes a real 4K rendition for this sample; HDR,
  source mastering quality and sustained bitrate were not measured.
- The observed HLS media playlist returned HTTP 200, 254,513 characters,
  1,658 EXTINF entries, ENDLIST and EXT-X-MAP, with no EXT-X-KEY.
  Its MP4 init returned 200 (1,210 bytes for 1080p; 1,212 for 2160p),
  containing avc1 and mp4a sample entries. The first 1080p fragment returned
  200, 143,981 bytes. This is fragmented-MP4 HLS, not the current VidSrc
  MPEG-TS/PNG segment path. No encrypted-playlist workaround was involved.
- Observed manifest/subtitle host: moon.goldenkite.top. Init/segments:
  limesail.top. These are observations, not a permanent domain contract.
- Movy's own Dune Play action also decoded 1920×1080, time 3.387 s,
  87 frames, with the same Miami quality options.
- Selecting Hungarian on Movy triggered a real subtitle request. Fetching
  that observed request in its page returned HTTP 200, 63,732 characters,
  beginning WEBVTT. Other titles may have no matching subtitles.
- Breaking Bad S1E1, TMDB 1396: Vidy decoded 1920×1080, readyState 4,
  time 7.744 s, 188 frames; fragments came from olivewave.top. Its UI
  reported no subtitles for this selected source. Its offered 2160p option
  was not tested.

## Independent access and existing-code fit

After closing the Dune Vidy page, a new unrelated-origin page at example.org
fetched the exact observed 1080p playlist with credentials omitted. It returned
**HTTP 403**, 552 characters. The response was an error page, not an HLS playlist;
no valid init/segment or independent playback test followed. This demonstrates
that copying the captured URL alone did not work in that context. The minimal
required headers, referrer/cookie/IP binding, expiry and whether closing the
provider affects access have not been isolated. Do not claim that a particular
relay configuration or standalone playback has been proven.

The current code also rejects this transport before playback:
`native/CineSphere.Direct/Host/StreamCapture.cs` and
`src/lib/streamHandoff.ts` explicitly reject EXT-X-MAP. The existing VidLink
relay is specific to DASH and its observed host/path family; it is not already
a generic Vidy HLS relay. Merely adding a provider URL or widening the existing
VidSrc origin check cannot deliver native playback.

A native implementation would need session/generation-bound Vidy capture,
bounded parsing/rewrite of HLS MAP and segment URLs, preservation of available
renditions, validated resource access (potentially a session-bound native relay,
subject to an actual header/access probe), subtitle capture, provider identity,
resume/progress and web-player fallback. Keep source URLs and session material
in memory. Avoid the VidSrc PNG transformation for ordinary fMP4 fragments.
Public assets show multiple server adapters and HLS/DASH support, so handling
one sampled Miami HLS stream must not imply all servers share that transport.

The recommended next scope is a Vidy provider plus an fMP4 handoff proof of
concept. First prove independent playlist/init/segment access and decoded
playback, then implement production capture and validation. Physical TV
4K playback, audio, subtitles, seeks, resume, long sessions, expiry and fallback
remain explicitly unverified. No automatic selection or default change was made.

## Work and verification evidence

- Initial Python urllib page probes returned HTTP 403. Ordinary curl GETs later
  succeeded; no challenge bypass was attempted. This discrepancy is not a
  conclusion about TV access.
- `curl -sS -L --max-time 25 -o /tmp/bigscreen-vidy.html -w ...
  'https://www.vidy.st/movie/693134?autoplay=true'`: exit 0, HTTP 200,
  17,751 bytes. Equivalent Movy Interstellar title and Vidy documentation
  requests exited 0, HTTP 200, 106,358 and 47,836 bytes.
- Ordinary curl reads of the public Next.js movie, webpack, app, engine and
  sources chunks exited 0. The engine and sources chunks returned HTTP 200,
  5,972 and 18,091 bytes. No private signed source endpoint was synthesized.
- `rg -n 'EXT-X-MAP|EXT-X-KEY|mp4|ENDLIST|EXTINF|Allowed|allowed'
  src/lib/streamHandoff.ts native/CineSphere.Direct/Host/StreamCapture.cs
  src/features/playback/useStreamPlayback.ts`: exit 0; confirmed MAP rejection.
  Targeted sed reads of both validators exited 0.
- `preview_open` / `preview_evaluate`: movie, quality selection, manifest/init/
  first-fragment fetches, subtitle fetch, episode decoding and independent-origin
  access observations above. One Movy snapshot timed out; the subsequent
  evaluate succeeded. These are research observations, not accepted provider tests.
- At the user's request, both remaining videos were muted, volume set to zero
  and paused; evaluate confirmed allMuted/allPaused true for both. All four
  investigation tabs were closed. Future playback tests must start muted.
- A temporary full-manifest collection could not be stored as a plain
  serializable tool result; corrected collection retained only its URL in
  session memory. No source URLs, signatures or cookies are stored in this record.
- Documentation-only investigation: application suites were not rerun. Final
  documentation-link and whitespace checks are recorded in the backlog completion.
