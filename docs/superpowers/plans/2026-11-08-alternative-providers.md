# Alternative playback providers

User authorization: investigate other domains/services and implement promising options.

Design (scope revised 2026-11-08 after live probes): add the separately identified
`vidlink` web provider using its documented TMDB movie and specific-episode routes.
VidSrc.sh and VidFast were dropped after live Chromium blank-page/block results. Reuse
web playback, resume prompts and explicit provider selection. Preserve defaults,
existing progress identities, and the `.buzz`-only capture trust boundary. Do not
infer picture quality from HTTP responses or assume similarly named domains are
interchangeable. An automatic fallback chain would obscure provider changes and
cannot distinguish iframe load from successful playback; explicit choices are
preferred. No new dependency or deployment is needed.

Implementation runs in the existing dirty checkout to preserve in-flight quality
and playback changes. `docs/backlog.md` item 14 is the ordered open-work record.

Status: implementation and automated verification complete; physical acceptance
remains open in backlog item 14. Research completed: official docs inspected;
movie pages HTTP 200 on all three candidates; `.sh` episode page HTTP 200;
older `.ru`/`.su` mirrors failed connection/DNS. Unit tests first failed because
`webProviderUrl` was missing (3 failures, 3 existing passes).

Validation scope: test routes, positive IDs, resume/restart, preference persistence,
movie/episode UI flow, exact native host/path allowlists and capture isolation.
`npm run check` exited 0: types/lint/format/builds passed; 226 unit,
164 browser and 58 Direct-host tests, 910 HTTP integration and 37 native
policy/bounds checks passed. `git diff --check` exited 0. Independent review
reported no actionable findings. See the [final research and verification
record](../../reviews/2026-11-08-alternative-providers.md). Physical
TV/provider picture, audio, ads, subtitles, remote and resume acceptance requires
explicit user sign-off and remains in the backlog.
