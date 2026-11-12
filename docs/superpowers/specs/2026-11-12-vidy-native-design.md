# Vidy native playback design — 2026-11-12

Status: native approach selected and written design approved by the user on 2026-11-12.
Implementation and automated verification are complete; TV installation has not started. Open work remains in
[backlog item 15](../../backlog.md); this document is the design, not a second
ordered task list.

## Intent

Make Vidy's observed higher-resolution sources available through CineSphere's
existing native playback controls, with Vidy's web player as fallback. Preserve
the existing provider choices and default. The user selected native playback
with web fallback on 2026-11-12 and requires playback investigations to be muted.

The [investigation](../../reviews/2026-11-12-movy-vidy-investigation.md) observed
Dune decoded at 3840×2160, a TV episode at 1920×1080, and a Hungarian WebVTT
subtitle. These are individual desktop observations, not quality guarantees or
physical TV/provider acceptance.

## Approaches

The selected approach adds Vidy as a provider and a separate, bounded fMP4 HLS
capture/relay path. It reuses our controls, progress and subtitle presentation,
while retaining a provider fallback. It requires more work than an embed alone
because the observed playlist rejects an unrelated-origin request and our
current HLS validators reject EXT-X-MAP.

A web-only provider is smaller but leaves playback in the external provider UI;
it does not meet the selected native-control direction. Extending the VidSrc
capture by merely relaxing its validators is insufficient: VidSrc's stream
addresses, server selection and PNG-prefixed MPEG-TS handling differ. Reusing
VidLink's DASH parser for an HLS stream would conflate transports. Share small
transport-neutral helpers only where this makes validation clearer.

## Scope and compatibility

Add Vidy to provider settings, playback setup, persisted provider identity,
phone launch paths, native policy, progress/resume, Next and diagnostics. Use
`https://www.vidy.st/movie/{tmdbId}` and
`https://www.vidy.st/tv/{tmdbId}/{season}/{episode}`. Validate IDs and episodes
as today; map resume/start-over to Vidy's `progress` query parameter. Browser
preview uses the embed; Direct attempts capture and retains an explicit
**Open Vidy** fallback without recapturing endlessly.

First-release native scope is unencrypted, finite fMP4 HLS VOD with one muxed
AV initialization map per rendition and ordinary complete media fragments.
Do not support Vidy DASH, DRM, encryption keys, live playlists, low-latency HLS,
byte ranges, external audio/subtitle media groups or unknown URI-bearing tags
in the first native path. Unsupported sources stay in Vidy's player. Broader
server/transport support is later work, not a reason to broaden this parser.

No default-provider change, automatic deployment, installation or TV launch.
Keep unrelated workspace changes, VidSrc and VidLink behavior intact.

## Access proof before production capture

First run a temporary, bounded probe against an ordinary Vidy provider session,
muting video elements before allowing playback. Observe actual media requests;
do not synthesize private signed API requests or reconstruct their signing.
Test the observed playlist, init and first fragments outside that page, with
no credentials and then the relevant observed provider Referer/Origin headers.
Keep addresses/session material in memory and output only sanitized status,
byte counts, codec and decoding evidence.

Prove a fresh independent player can decode picture and seek while the provider
page is closed. Video dimensions plus advancing decoded frame counters are
required; an advancing audio timeline is insufficient. Test the higher-quality
rendition when exposed. Verify WebVTT access too. A relay using fixed provider
headers is a hypothesis until the probe establishes it.

If header-based relay access works, use only that demonstrated header set. Do
not add session-cookie forwarding or an upstream arbitrary-header API. If access
requires those mechanisms or independent decoding cannot be demonstrated, keep
the implemented provider web-capable, document the native limitation and return
to the user with the specific evidence before broadening scope. Never label an
unproven native handoff complete.

## Capture and rendition selection

Add a dedicated Vidy capture script, enabled only for a validated Vidy launch,
the active provider document, matching generation and launch ID. Observe the
provider's actual resource history and its offered quality controls. Capture
bounded media playlists and their actual bases. Avoid replaying the private
source API. Confirm a rendition belongs to the current source/server before
including it; stale resource history must not mix servers or titles.

Support at most eight renditions, one MB per playlist and four MB of playlists
per bundle, at most 20,000 fragments in the bundle and 24-hour VOD duration.
Use a 90-second total capture deadline with bounded individual requests and
cancellation on navigation/new launch. Preserve supported offered qualities,
including 2160p where actually present. Do not guess adjacent rendition URLs or
invent CODECS/BANDWIDTH metadata. If accurate master metadata is absent,
retain the selected observed rendition; metadata extraction and explicit
quality selection are builder decisions constrained by observed evidence.

An initial implementation may stay with the provider-selected rendition rather
than synthesizing an inaccurate adaptive master. That limitation must be visible
in the implementation record; the integration must not claim automatic 4K or
adaptive quality where not demonstrated. Bounded probing of offered quality
controls is allowed to choose the highest independently playable rendition.

## Native HLS relay and validation

Register validated captured manifests in a dedicated Vidy HLS relay. The app
receives an opaque local manifest URL plus provider/transport identity, never
an arbitrary remote-fetch endpoint. Rewrite EXT-X-MAP and every media URI to
opaque local resource IDs. Child playlists, when supported through a genuine
master, must be parsed and registered before serving. Reject unknown external
references and malformed attribute lists; never rely on a broad regex replacing
only non-comment lines. Resolve relative URLs against their actual response URL.

Permit HTTPS only, port 443, no credentials, fragment, control characters,
backslashes, IP literals or local hostnames. Start with the observed media hosts
`moon.goldenkite.top`, `limesail.top` and `olivewave.top`, constrained to their
observed `/vd/` resources. Other hosts fail to web fallback until separately
investigated. Validate every redirect against the same policy, cap redirects at
three, resolve DNS and connect only to a validated public address. Disable
ambient cookies and proxy behavior. Add no general-purpose HTTP relay.

Follow the existing trusted-app authorization model (`X-CineSphere-TV: 1` and
trusted origin enforcement); no phone or provider document can claim relay
resources. Use four concurrent requests, 16 MB maximum per init/media response,
10-second connect and 30-second resource deadlines, and one-hour absolute
registration expiry, with at most one current Vidy bundle. These limits are
builder defaults and can be lowered or adjusted with captured evidence; keep
all resource counts and aggregate manifest memory bounded. Do not buffer the
whole movie. Cancel in-flight work and release registrations on replacement,
leaving playback, expiry and host disposal. Upstream errors become bounded
stage/status diagnostics without URLs, tokens, headers or raw response bodies.

Preserve upstream bytes. Vidy's fMP4 fragments must not go through the VidSrc
PNG-prefix stripping loader. If byte-range support becomes necessary, return
to design rather than passing arbitrary Range requests upstream.

## Player, subtitles and errors

Represent the new source as Vidy plus an explicit fMP4 HLS relay transport;
do not disguise it as a VidSrc playlist or VidLink DASH stream. Validate opaque
relay URLs in the app before use. Use the already bundled hls.js, with a loader
that supplies trusted-app authorization only to that session's local routes.
Retain play/pause, timeline seeking, resume, Next and phone control semantics.
Use provider-aware failure messages and explicit Retry / Open Vidy actions.

Capture only subtitle URLs observed from the selected source/page. Retrieve
WebVTT in the provider session or through the proven bounded relay path;
reuse the existing in-memory subtitle limits (64 tracks, 256 KB each, four MB
total, 12-second capture budget), label validation and claim lifecycle. Default
Off. Missing or failed subtitles must not block picture playback. Hungarian is
available only when the source supplies it; do not promise it catalog-wide.

Keep capture, claimed source, buffering, decoded/presented frame evidence,
errors and release distinct in diagnostics. Use Vidy identity throughout,
including persisted progress and fallback; add no source URLs or session values
to logs. Provider postMessage support, if used, must validate exact expected
origin, source window, payload bounds and current launch; ignore stale events.

## Verification and delivery

Use meaningful regression cases for provider URL/resume validation, persisted
identity, stale generation/launch rejection, unsupported HLS directives,
MAP/media rewriting, host/path/DNS/redirect restrictions, response bounds,
authorization, cancellation/expiry, fMP4 byte preservation and fallback.
Exercise controls, progress, subtitles Off, Next and provider-aware errors in
browser/Direct harnesses. Demonstrate failures before implementing each change.

Run focused suites while building, then `npm run check`, `npm run build:direct`
and `git diff --check`. Record exact outputs and any environment limitations.
Live probes must start muted and close investigation tabs afterward. Keep the
backlog current and store implementation evidence in a review record. Product
and native tests cannot certify physical TV/provider acceptance. TV picture,
audio, sustained 4K, subtitles, seeking, expiry and fallback remain open until
the user explicitly signs them off. Building is authorized after design
approval; installing or launching on the TV is outside this design's delivery.

## Design review evidence

The independent builder check returned “nothing important left” on 2026-11-12.
Python design-link and status assertions passed;
`git diff --check -- docs/backlog.md docs/superpowers/specs/2026-11-12-vidy-native-design.md`
exited 0. Product suites were not run because product code is unchanged.

## Implementation clarification — 2026-11-12

The builder selected the design-permitted bounded quality-control probe: choose
the highest offered rendition and require a fresh post-action playlist plus a
changed ready video source. If already selected, probe through an alternate
quality first. This was necessary to fix independently reproduced stale-history
capture; uncertain ownership fails to web fallback. Captions are staged until
final stability. The chosen rendition is retained without synthesizing an
adaptive master. See the [implementation record](../../reviews/2026-11-12-vidy-native.md).
