# Whole-codebase review — 2026-10-29

Scope: all 27 application source files, tests, build/package scripts, Vite/Tizen configuration, and documentation. Parent reviewed App, Details, progress/Continue Watching and integration paths; independent read-only reviewers examined catalog/state/setup and playback/platform paths. Included tracked and untracked changes. No TV installation or external-player availability claims.

## Fixed findings

- P2: SourceDialog launched playback after Back/Cancel during a pending source save. Guard completion and errors after close/unmount; regression delays the actual IndexedDB transaction completion.
- P2: Next-episode autoplay could fire after hiding the app. Hiding cancels the countdown; automatic next and initial play check visibility. Regression hides during the ended countdown and advances the clock.
- P2: Native resume used a fixed ten-second cutoff, so short videos and explicitly unwatched positions silently restarted. Use the same completion rules as watched-state selection; unit coverage includes short videos and overrides.

## External-frame focus finding — resolved by keeping app focus

The original P1 transferred keyboard focus into a cross-origin frame with no dependable return path. External frames are now display-only (excluded from directional, Tab and pointer entry); accidental frame focus is reclaimed. Watch fullscreen uses an app-owned focus surface; Back/OK reveals controls and the next Back exits playback. Provider-page interaction is unavailable. Native playback retains playback controls. This deliberately avoids an unsupported remote bridge; provider availability and actual Samsung behavior still need device testing.

Reference: Samsung's [TV Web interaction guide](https://developer.samsung.com/smarttv/develop/guides/user-interaction/user-interaction.html) states that tizenhwkey is unsupported for TV Web apps. Regression tests use genuine cross-origin frames for both providers.

## Remaining engineering limits

External providers are experimental, metadata responses lack full runtime schema validation, and the IndexedDB metadata cache is not pruned. Signing and installation scripts retain local SDK/profile/TV paths. These are documented limitations; no concrete additional correctness defect was confirmed in the catalog/UI/state review. Automated checks cannot establish provider availability or device compatibility.

## Final validation

`npm test`: 25 passed. `npm run build`: TypeScript and production bundle passed. `npm run test:browser`: 63 passed. `git diff --check`: clean. Source/test/docs credential-pattern scan returned no matches; generated artifacts and local environment files are ignored. This verification did not sign, install, publish, or contact a TV.
