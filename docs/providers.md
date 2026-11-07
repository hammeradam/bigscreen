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

No stream extraction is needed for the documented embed flow, and no production extractor has been added. The user reopened this scope on 2026-11-07; the [investigation](reviews/2026-11-07-vidsrc-stream-investigation.md) demonstrated independent HLS playback with playlist transfer and segment preprocessing. Integration is implemented and automated checks pass; physical provider acceptance remains open in backlog item 11. The reviewed public interface is an embed API, not a direct HLS/MP4 resolver. A future native-TV source adapter should use a documented media-source API with stable playback URLs and explicit access information. Scraping rotating or protected player internals would not provide a dependable no-backend integration.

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
