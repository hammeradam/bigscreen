# Playback providers

## VidSrc web player

The default playback mode opens VidSrc's documented iframe endpoint from the existing TMDB ID. Movies use `https://vidsrc.buzz/embed/movie/{id}`. Episodes use `https://vidsrc.buzz/embed/tv/{id}/{season}/{episode}`. No stream URL is requested from the user in this mode. Season and episode must be positive integers; select an actual episode rather than opening an ambiguous series URL.

Reference: https://vidsrc.buzz/#endpoints and https://vidsrc.buzz/#rules (reviewed 2026-10-22).

The documentation states that embeds must be loaded in an iframe, not fetched as direct media, and must not carry a sandbox attribute. The player is ad-supported. CineSphere creates a separate cross-origin frame, allows that frame origin explicitly in its CSP, and never sends the TMDB token or stored native sources to the provider. The parent app keeps scripts restricted to its packaged code. The external origin runs its own scripts and advertising, outside the parent app's control.

## Verified and unverified behavior

- Live browser inspection of the Dune: Part Two embed showed its playback controls, a duration of 2:45:47 and an advancing position. This is browser evidence only, not a guarantee about content or TV compatibility.
- The live player started despite the `autoplay=false` query parameter. Do not assume that the provider honors that preference.
- Automated tests use a labeled mock provider page. They verify movie/episode URL construction, the absence of the stream-URL dialog in embed mode, fallback to the native player and rejection of invented progress messages. They do not certify the external service.
- The public documentation does not describe a playback-control or progress-event API, so CineSphere does not rely on one. Direct reads and seeks the provider page's own top-level video through the same injected script it uses for cursor control, and the phone shows playback controls only while that video exists. When the page falls back to a cross-origin frame there is no reachable video and the phone hides those controls. CineSphere does not write fabricated watch progress or trust arbitrary page messages. Existing native resume entries explicitly reopen the native player.
- Cross-origin frame key events do not bubble to the parent app. The toolbar starts with focus on Enter player; when the user enters the frame, the provider owns input handling. The visible Back/Reload/Use native player controls remain outside it. Return from inside the frame, D-pad navigation, fullscreen, ads/popups and native media keys must be tested on the target Samsung TV. They are not guaranteed by this integration.
- On app hiding, CineSphere removes the frame to stop external playback. Returning requires a reload; there is no synchronized resume position.
- An iframe load event means a page loaded, not that a particular movie is available. The UI says the page opened and provides reload/native alternatives; it does not claim successful streaming based on load alone.

Samsung documents iframe support and platform limitations here:
https://developer.samsung.com/smarttv/develop/getting-started/quick-start-guide.html

## Native player

Choose Native player in Settings, or Use native player from the embed toolbar. This retains the existing direct HTTPS source, optional WebVTT track, progress saving and per-episode autoplay flow. Sources remain in IndexedDB.

## Stream URL automation

The user reopened direct playback on 2026-11-07; the [investigation](reviews/2026-11-07-vidsrc-stream-investigation.md) demonstrated independent HLS playback with playlist transfer and segment preprocessing. The Direct host now captures bounded unencrypted MPEG-TS VOD playlists inside the provider session and hands them to the app in memory. Physical provider acceptance remains open in backlog item 11. The reviewed public interface is an embed API, not a stable direct HLS/MP4 resolver; capture depends on the provider's current page structure and session URLs.

### Quality selection — 2026-11-08

The live Dune: Part Two check found that the default SWM1 server offered only
480p, while VNR decoded at 2149x900. VEM-1 offered an adaptive 268p/534p ladder.
These are observations for one title, not a catalog-wide quality ceiling.

Capture now compares up to six existing server-menu choices within a 45-second
comparison budget, allowing at most five seconds for each server to expose its
playlist requests. Supported sources are ranked by their highest rendition's
pixel dimensions, then declared bandwidth. This can add startup time, especially
when a server is unavailable. Resolution and declared bandwidth do not establish
subjective picture quality or prove segment playback on the TV.

The selected server's supported quality levels (up to eight, 1 MB per playlist,
2 MB combined) pass through the generation/launch-bound native bridge. The app
validates each playlist and reconstructs an adaptive HLS master using local blob
URLs; Hls.js can switch among those levels as bandwidth permits. Single-rendition
servers remain fixed quality. Codec and video-range metadata are preserved.
Blob URLs are revoked when playback exits or retries; playlists are never saved
as permanent sources. Unsupported sources retain the existing provider fallback.
Subtitle capture runs after restoring the selected server. Physical TV quality,
HDR/color reproduction, subtitle and fallback acceptance remain pending.

## Saved VidSrc launch position — 2026-11-07

VidSrc URLs now include `startAt=<whole seconds>` when the title/episode has a
saved unfinished position; unknown positions omit it. Completed entries restart
without forwarding their old end position. This is documented by
[VidSrc's published API](https://vidsrc.sh/vidsrc/docs/). The configured .buzz
mirror could not be verified against that documentation, so honoring the query
on the physical TV remains pending user sign-off. A browser regression confirms
the actual Direct launch URL contains the saved timestamp. This does not add
ongoing VidSrc progress capture.

## Observed provider progress — 2026-11-07

Direct now uses the same top-level HTML video observations for the phone's live
seek bar and saved progress. Samples are bound to the current native navigation
generation and trusted title/episode context; non-finite, absent or impossible
readings do not overwrite saved progress. Native app-private data persists valid
readings periodically and flushes on pause/return. The app imports newer readings
into IndexedDB on return/startup, without restoring removed entries or overriding
newer local edits. The phone library overlays the same observed positions.

Known provider positions offer Continue / Start over on phone and TV. The native
host also interprets `startAt` as a seek target for the accessible video, uses the
same currentTime setter as the phone seek control, and saves the resulting
observed position after confirmation. This does not rely solely on the provider
honoring that URL parameter. If no top-level video is reachable, no new progress
is invented and the last valid position is retained. Physical provider behavior
still requires user sign-off.

## VidLink alternative — 2026-11-08

Choose **VidLink** in Settings → Playback provider, or during playback setup.
It opens `https://vidlink.pro/movie/{tmdbId}` or
`https://vidlink.pro/tv/{tmdbId}/{season}/{episode}` with documented `autoplay`
and optional `startAt` parameters. It uses the external web player in Direct
cursor mode, with the browser iframe fallback for local preview. Saved progress
retains VidLink's identity. Its own stored progress can override the requested
start time, and inaccessible cross-origin video limits observed controls.

VidLink is an additional option; the default is unchanged. Direct stream capture
and the native loading cover remain restricted to VidSrc.buzz. The live probe
observed advancing time and subtitle text but no decoded picture dimensions;
picture quality and physical TV compatibility are unverified. VidSrc.sh returned
a blank page and official VidFast.vc blocked the headless probe, so neither is
added. See the [research and verification record](reviews/2026-11-08-alternative-providers.md)
and [VidLink's API documentation](https://vidlink.pro/).


### VidLink direct-stream feasibility

The [follow-up investigation](reviews/2026-11-08-vidlink-stream-investigation.md)
captured unencrypted DASH/HEVC manifests and SRT subtitle metadata. A fresh
reference player advanced and sought with the provider closed through a temporary
provider-header relay, but decoded no video because the desktop Chromium lacks
the sampled HEVC codec. Native integration needs a distinct DASH transport,
bounded native media relay and SRT conversion; it is proposed in backlog item
15. VidLink remains web-player-only and TV picture decoding is unverified.


### VidLink native DASH integration — 2026-11-08

The follow-up [native implementation](reviews/2026-11-08-vidlink-native.md) now
captures the observed static unencrypted DASH MPD in Direct and plays through
the app's existing controls using bundled dash.js and a bounded native media
relay. Captured SRT subtitles are converted to WebVTT and start Off. Resume,
progress, Next and fallback retain VidLink identity; unsupported video codecs
produce an explicit **Open VidLink** action. New launches, leaving the player
and one-hour expiry release the in-memory relay. Browser preview remains a web
embed. Earlier web-only statements above describe the investigation stage.

The live production script captured a real MPD and eleven subtitle languages;
the actual relay delivered video/audio fragments with HTTP 200. Physical TV
HEVC picture decoding and provider acceptance remain unverified. The selected
MPD is preserved; separately offered source MPDs are not merged into a new
quality ladder. A development TPK was built; the installed TV build is unchanged.


## Playback source diagnostics

The [diagnostics update](reviews/2026-11-08-playback-diagnostics.md) adds
`current.playback.latest` and `current.playback.history` to `/tv/diagnostics`.
Native-derived provider/transport identify VidLink/DASH, VidSrc/HLS and external
web launches. Capture and claim stages are separate from decoded/presented frame
evidence; dimensions without a frame counter do not certify decoding. Final
metrics survive release and navigation-log rollover. The bounded journal stores
no source URLs, raw errors, credentials or launch IDs. This update is packaged
but not installed on the TV; it will report only playback after installation.


## Vidy native fMP4 HLS — 2026-11-12

Choose **Vidy** in Settings → Playback provider or playback setup. Movie and
TV routes use TMDB IDs; resume/start-over use `progress`. In Direct, supported
unencrypted fMP4 HLS VOD sources use app controls and session-only native relay
routes. Browser preview uses the published Vidy embed. **Open Vidy** returns
to its web player without repeating capture for that launch.

Capture selects the highest offered quality and verifies a fresh source before
handoff. It preserves that rendition rather than constructing an adaptive
master. Subtitles are captured when available and start Off. Supported CDN hosts
and playlist structures are deliberately bounded; unsupported sources remain in
the web player. Default provider is unchanged. See the
[implementation and evidence](reviews/2026-11-12-vidy-native.md).

Muted desktop probes exercised the production capture and C# relay, decoded
4K picture and sought with the provider closed. Physical TV/provider acceptance
remains unverified; this implementation has not been installed or launched on TV.

### Tulsa King compatibility repairs — 2026-11-14

Vidy capture also supports the observed unencrypted `/fine/` TS master format.
It preserves the highest advertised video rendition and the declared default
separate audio track through opaque native master/child routes. A fresh document
can capture its startup request before the first native poll; SPA navigation
requires a newly observed master. This handoff carries only the default audio,
not every audio track in the provider master.

The relay accepts fragments up to 32 MiB with two concurrent upstream requests,
addressing the observed 17,289,212-byte S01E02 fragment. Capture retry reasons
and HLS network/media failure categories are retained without raw source URLs.
See the [reproduction, repair and verification record](reviews/2026-11-14-tulsa-capture.md).
Physical TV acceptance remains pending.
