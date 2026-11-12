# Nuvio Magyar HTTP review — 2026-11-08

Status: review complete. Recommendations are proposals, not approved product
changes. Follow-up evaluation is tracked only in backlog item 13. No runtime
code, installed app, provider settings or device acceptance state was changed.

## Scope and evidence

Reviewed [Player798xy/nuvio-magyar-http](https://github.com/Player798xy/nuvio-magyar-http)
at commit `86785f17066c9418b9aceb6bc9f18c8c83b0269d` (2026-11-07), using a
read-only temporary checkout. Compared it with the current working tree,
including the uncommitted VidSrc quality work. That work already compares
provider servers and preserves a rendition ladder; these are not missing
features to propose again.

The external package and manifest report v2.6.2; `ALL_SCRAPERS` contains 13
providers. Its README says v2.3.0 and the package description says 14 sources.
Treat the README's availability percentages as author claims. This review did
not verify playback, providers, geolocation behavior or Samsung compatibility.

## Useful ideas for CineSphere

### Optional Hungarian source discovery — recommended first evaluation

Their [resolver](https://github.com/Player798xy/nuvio-magyar-http/blob/86785f17066c9418b9aceb6bc9f18c8c83b0269d/src/utils/meta.js)
accepts `tmdb:<movieId>` and `tmdb:<seriesId>:<season>:<episode>`;
the episode stream resource uses type `series`, whereas ours uses `tv` for
TMDB series. Their stream endpoint is `/stream/{type}/{id}.json`.
This offers a plausible adapter boundary without replacing our TMDB catalog.

Proposed experience: Play resolves compatible sources; the user can choose a
Hungarian candidate or use an existing provider. Keep metadata language,
preferred audio language and subtitle preference separate. A Hungarian title
or a Hungarian website does not prove that a specific stream has Hungarian audio.

Prefer evaluating a user-configured resolver service over embedding thirteen
scrapers in the TV bundle. The scrapers use Node APIs, provider sessions and
frequently changing site structures. An external service adds deployment and
availability costs; the current core app is local-first. Do not send our TMDB
bearer token to a public resolver. Check actual MP4/HLS compatibility, headers,
CORS, expiry, subtitle delivery and episode identity before integration.

Our `Source` currently combines saved user URLs with session-only VidSrc
capture. Introduce a validated candidate model and a separate resolver boundary
if this proceeds. Do not relax the VidSrc handoff's origin checks to accept
arbitrary addon results. Persist the title/provider selection when appropriate,
and resolve fresh expiring URLs for each launch.

### Better source information and matching

Their [aggregation](https://github.com/Player798xy/nuvio-magyar-http/blob/86785f17066c9418b9aceb6bc9f18c8c83b0269d/src/addon.js)
deduplicates URLs, sorts candidates and labels uncertain matches. Their
[Videa matcher](https://github.com/Player798xy/nuvio-magyar-http/blob/86785f17066c9418b9aceb6bc9f18c8c83b0269d/src/scrapers/videa.js)
checks title, sequel number, year, runtime and episode markers, with an
allowance for PAL speedup. These ideas help if we add search-based sources;
our existing providers are addressed by TMDB ID, so heuristic title search
would not improve their identity mapping.

Expose source, measured/declared resolution, known language and match evidence.
Use explicit verified/unknown/mismatch states. Prefer compatible, correctly
identified, reliable sources before resolution. Unknown metadata must stay
unknown. Handle alternate cuts, specials, remakes and episode numbering rather
than copying one runtime tolerance across all content.

### Faster startup with optional alternatives

Their resolver uses parallel scraper requests and per-provider time budgets.
Our current quality comparison can spend up to 45 seconds inspecting servers.
A future policy could try the last successful compatible server first, then
compare alternatives on failure or when the user asks for better quality.
Measure startup time and resulting quality before changing that policy; a
fast low-quality result should not silently defeat the user's quality preference.

Cache provider preference and short-lived health evidence, not permanent token
URLs or a promise of availability. Abort unneeded work when the user exits.

### Hungarian discovery shelves

Their [catalogs](https://github.com/Player798xy/nuvio-magyar-http/blob/86785f17066c9418b9aceb6bc9f18c8c83b0269d/src/catalogs.js)
include Hungarian films, classics, family programs and weekly deterministic
rotation. Ours currently fetches weekly trending movies and popular TV.
Hungarian originals and classics would give Home a stronger local identity;
weekly rotation can refresh suggestions without disrupting focus mid-session.

Separate a curated recommendation from a recently resolved source. Their
catalog code merges static pools with TMDB results without checking every
title's streams, so it does not establish the advertised playback guarantee.
A future availability label needs a timestamp, expiry and clear unknown state.
Do not resolve every card on the critical Home-loading path.

### Live TV — separate, later scope

MédiaKlikk channels and archive programs are interesting content additions.
Live TV needs its own playback semantics: our `MediaType` is movie/TV series,
and captured playback requires `EXT-X-ENDLIST` VOD. Live playback would need
a separate target, live-edge controls and different progress behavior; it
cannot safely be enabled by removing the VOD guard. Geographic restrictions
and device playback remain unverified.

## Patterns to avoid

- **Unrestricted proxy destinations.** In
  [proxy.js](https://github.com/Player798xy/nuvio-magyar-http/blob/86785f17066c9418b9aceb6bc9f18c8c83b0269d/src/utils/proxy.js),
  caller-provided HTTP(S) destinations reach `fetch` with redirects followed,
  without private-address rejection or authentication at the exposed routes.
  A stubbed-fetch probe confirmed a loopback URL passes through. Do not port
  this into our privileged host. Our deferred segment CORS issue in backlog
  item 11 remains separate; any proxy must preserve session boundaries, check
  destinations and redirects, and bound requests and responses.
- **False verification.** `yearVerified !== false` treats an absent field as
  verified for ranking and the good-results decision. Runtime validation also
  deliberately permits unknown duration. Neither establishes content identity.
- **Background work despite fallback staging.** Both scraper groups start
  before fast results are awaited. Slow results may be discarded even though
  requests already ran. `Promise.race` timeouts do not cancel scraper work,
  and metadata lookup occurs before those scraper budgets start.
- **Success-shaped failures.** Several routes return empty successful JSON on
  exceptions. Our adapter should distinguish no matches, timeout, provider
  failure and incompatible media, retaining a useful user recovery action.
- **Weak verification script.** `scripts/verify.js` prints success symbols for
  counts/status without assertions for most expected outcomes. It cannot
  certify provider availability or playback merely by exiting successfully.
- **Unreviewed reuse.** No root LICENSE/COPYING file was found. Prefer learning
  from the architecture and evaluating the protocol; establish reuse permission
  before copying source/assets. Do not inherit bundled credentials or the
  proxy's hardcoded forwarded IP headers.

## Validation performed

- `git ls-remote https://github.com/Player798xy/nuvio-magyar-http.git HEAD`
  exited 0 and returned the commit above.
- `git clone --depth 1 https://github.com/Player798xy/nuvio-magyar-http.git /tmp/bigscreen-nuvio-review-20261108`
  exited 0; `git -C /tmp/bigscreen-nuvio-review-20261108 log -1 --format='%H%n%ci%n%s'`
  exited 0 and pinned the source revision.
- Two inline `node <<'NODE'` assertion probes exited 0. The first stubbed
  `global.fetch`, metadata and two scraper functions: confirmed loopback URL
  forwarding without network access, eager slow-scraper invocation, and
  acceptance of a 720p fixture with absent `yearVerified`. The second called
  the exported matchers: rejected a two-minute clip for a two-hour movie,
  accepted its PAL-length equivalent, accepted unknown duration, and rejected
  Shrek 2 for Shrek. It also asserted 13 scrapers, v2.6.2 and absence of a root
  LICENSE/COPYING file. These are isolated code-behavior checks, not the
  upstream test suite or live playback tests.
- No dependencies installed; no upstream `npm test`, application test suite,
  TV deployment or physical/provider acceptance was performed for this
  documentation-only review.
- `git diff --check` exited 0. An inline `python3` documentation check exited
  0: this review exists, backlog numbering is consecutive from 1 to 13, item
  13 has exactly one detail section, and all local backlog links resolve.
