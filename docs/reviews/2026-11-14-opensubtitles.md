# OpenSubtitles implementation — 2026-11-14

The native player subtitle menu now always offers Find on OpenSubtitles,
including when provider tracks are absent. Manual language-filtered search
uses the movie TMDB ID or parent-series TMDB ID plus season and episode.
Selected downloads become session-only WebVTT Blob tracks; Off clears them.
Provider and attached-URL tracks remain selectable. Failed searches/downloads
leave the working subtitle track active. Back returns from search to the menu.

## Setup

In native playback open Subtitles → Find on OpenSubtitles → OpenSubtitles setup.
Enter an OpenSubtitles.com API key. Optionally add account username/password
for its download allowance. Native private storage retains the key and login
token, not the password; the WebView receives neither stored credentials nor
signed download links. Disconnect deletes the stored credentials. Browser
previews show a TV-only explanation. No real credentials were supplied here.

Official references: [API setup](https://opensubtitles.tawk.help/article/getting-started)
and [API reference](https://ai.opensubtitles.com/api-docs). Quotas are controlled
by OpenSubtitles; they are surfaced as readable failures in the search flow.

## Execution decisions

User approved the design with “do it”; implementation proceeded inline.
Created feature branch `feat/opensubtitles-search` in the shared workspace:
existing uncommitted player/native changes are dependencies and were preserved.
No commit, deployment, TV installation or real provider request has been made.
Independent code review requested under the executing-plans/review skills.

## Verification evidence

- Native test-first run: `npm run test:native` failed because the new service
  type did not exist, then passed after implementation: 1058 Direct HTTP checks
  and 37 native policy/bounds checks. A pre-existing NetworkDeviceControls
  nullable warning remains.
- `npm run check:types` exited 0; `npm run lint` exited 0.
- Focused browser run initially found the old attached-track toggle expectation;
  the subtitle button now opens a menu, so its test must choose Attached
  subtitles/Off explicitly. Other seven focused subtitle tests passed.
- First full `npm run check` stopped at browser tests: 203 passed, five failed.
  Four expectations assumed the old disabled-subtitles/single-toggle behavior;
  updated those to navigate the always-available subtitle menu. The fifth was
  an ambiguous test status locator, corrected to target the search status.
- Independent review found remote language selection, short WebVTT timestamps,
  quadratic tag stripping and eager replacement issues. Replaced the native
  select with a remote-compatible language button, normalize both timestamp
  forms, strip markup in a linear scan, and stage hidden tracks before commit.
  Native short-timestamp test was observed failing before its fix; the remote
  language test failed before replacing the select and exposed a follow-up
  focus-layout issue. Search actions now use one column for predictable Down.
- Native rerun `npm run test:native` exited 0: 1069 Direct HTTP integration
  checks and 37 policy/bounds checks (including credential, origin/method,
  signed-download, oversized-response and adversarial-text cases).
- Final `npm run check` exited 0: types, lint and format passed; 268 unit,
  209 browser and 60 Direct-host browser tests passed; 1069 Direct HTTP
  integration and 37 native policy/bounds checks passed. Full output was
  captured at `/tmp/opensubs-check-final.log` during this session.
- After the last label-bound and layout edits, `npm run check:types && npm run
  lint && npm run check:format` exited 0. `git diff --check` exited 0.
- `.local/dotnet6/dotnet build native/CineSphere.Direct/CineSphere.Direct.csproj
  -c Release --no-restore` exited 0: zero warnings and zero errors. This checks
  Tizen compilation; no updated TV installation or device run is claimed.

All implementation steps are complete. Review findings are resolved with
remote-key, malformed-track, short-timestamp and adversarial-text coverage.
Downloaded tracks are staged hidden and checked for parsed cues before replacing
the active track; aborts and load failures keep the previous selection intact.
The branch remains `feat/opensubtitles-search`, with changes uncommitted so the
pre-existing shared workspace work is preserved.

Real OpenSubtitles search/download, credentials and language/track switching
on the physical TV remain pending explicit user sign-off.


## Search repair after credential setup — 2026-11-14

User reported “OpenSubtitles unavailable” when searching after setup. Root cause:
search parameters were appended in title-first order, but the provider sends
HTTP 301 to its alphabetical canonical URL. The native HTTP client deliberately
disables automatic redirects, so every such response became the generic
unavailable error. This happens before credentials are checked.

Evidence: credential-free requests made with a no-redirect Python opener returned
301 for the exact old movie query, with Location
`/api/v1/subtitles?languages=en&order_by=download_count&order_direction=desc&tmdb_id=693134&type=movie`.
The canonical query returned 403 without an API key, proving it passed the
redirect layer and reached authentication. This behavior is also documented by
[the provider](https://blog.opensubtitles.com/opensubtitles/how-to-build-a-movie-subtitle-finder-cli-with-python-and-the-opensubtitles-api).

Search now builds an ordinal-sorted, escaped query for both movies and episodes.
Season/episode IDs use invariant formatting. Credentials and redirect policy
are unchanged. A fake HTTP provider now redirects unsorted queries just like
the observed service: the new test failed before the fix on movie search.

Repair completed and installed as signed build `955f73128d18a1a1`.

- `npm run test:native` exited 0: 1073 Direct HTTP integration and 37 native
  policy/bounds checks passed. Its first regression run failed on the old
  movie search returning HTTP 301; both movie/episode cases now pass.
- `npm run build:tv -- --no-deploy` exited 0: TV/phone web bundles, native
  checks, Tizen builds and signature verification passed. Tizen builds reported
  zero warnings/errors. Existing web bundle-size and test nullable warnings
  remain outside this repair.
- Initial install failed because the TV transport dropped. `sdb connect
  192.168.1.87:26101` reconnected successfully.
- `node scripts/release.mjs install --tizen tizen --signed
  artifacts/tv-update/CineSphere-Direct-0.1.0-signed.tpk --development
  native/CineSphere.Direct/bin/Release/net6.0-tizen8.0/org.cinesphere.direct-0.1.0.tpk
  --device QE65S90FATXXH` exited 0 on retry: application successfully installed
  over the existing app, without uninstalling.
- `node scripts/release.mjs run --tizen tizen --package org.cinesphere.direct
  --device QE65S90FATXXH` exited 0: launched pid 21060.
- `node scripts/release.mjs verify --manifest artifacts/tv-update/build-manifest.json
  --url http://127.0.0.1:19376` exited 0: verified build `955f73128d18a1a1`.
- After launch, protected loopback status reported configured true, authenticated
  false; stored API key was retained. A Python POST to
  `/tv/opensubtitles/search` with movie ID 693134 and language en returned 36
  results through the TV's native service. No key, login token or password was
  read, printed or requested. No subtitle download quota was spent.
- `git diff --check` exited 0.

The observed live search response confirms the repaired API path. Physical menu
search, subtitle rendering/sync and movie/episode acceptance remain pending
explicit user sign-off; this automated request does not close backlog item 21.


## Selected subtitle download repair — 2026-11-14

After the search repair, user reported listed subtitles could not load.
Live native download of file 8628563 reproduced the conversion error. A
short-lived metadata-only diagnostic build showed 18 response bytes, with no
compression marker, UTF-16 BOM, WebVTT header, HTML or timing lines. The public
provider `/api/v1/infos/formats` returned output_formats:
`srt`, `sub`, `mpl`, `webvtt`, `dfxp`, `txt`. Our request used `sub_format: vtt`,
which is not supported. This contract mismatch was missed by the original
mock, which accepted arbitrary format names.

Changed the request to `sub_format: webvtt`. The new native test inspects the
actual request body: it failed before the one-line fix and passed after it.
`npm run test:native` exited 0: 1074 HTTP integration and 37 policy checks.
Temporary diagnostic code was removed from the final implementation.
Signed build `41d4b2cd4ea78999` installed and launched successfully. Validation:

- `npm run build:tv -- --no-deploy` exited 0; web/phone bundles, native checks,
  Tizen Release compilation (zero warnings/errors) and signing passed.
- `node scripts/release.mjs install --tizen tizen --signed
  artifacts/tv-update/CineSphere-Direct-0.1.0-signed.tpk --development
  native/CineSphere.Direct/bin/Release/net6.0-tizen8.0/org.cinesphere.direct-0.1.0.tpk
  --device QE65S90FATXXH` exited 0; upgrade retained app data.
- `node scripts/release.mjs run --tizen tizen --package org.cinesphere.direct
  --device QE65S90FATXXH` exited 0; launched pid 23285.
- `node scripts/release.mjs verify --manifest artifacts/tv-update/build-manifest.json
  --url http://127.0.0.1:19376` exited 0: matched build `41d4b2cd4ea78999`.
- A Node script called protected TV search/download for file 8628563 using the
  retained native credentials. It received a valid WebVTT response of 65,340
  characters. The same script loaded it as a hidden HTML subtitle track in
  headless Chromium and observed 1081 parsed cues; script exited 0. Only counts
  were printed; credentials, signed URLs and subtitle text were not exposed.
- The public `/infos/formats` query required no credentials. Its supported-format
  identifiers, rather than an assumed file extension, define the regression.
- `git diff --check` exited 0.

- `npx playwright test tests/browser/opensubtitles.spec.ts` exited 0: 4 passed.
  Initial runs found the language test racing the menu's animation-frame focus;
  the test now waits for initial Search focus before moving to the language
  control. No additional product behavior changed.

Download repair and checks are complete. No physical rendering/sync acceptance
is claimed; the user has been asked to retry on the verified build.
