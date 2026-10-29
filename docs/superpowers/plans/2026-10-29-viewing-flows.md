# Viewing flows

Implement all four requested improvements using existing React, IndexedDB and player components.

- Series: restore season from latest progress, resume unfinished episode, otherwise select next available episode across seasons; never launch TV playback without an episode. External players can continue an episode but cannot promise a timestamp. Show completed episodes as Watched.
- Watched: explicit persistent flag in Progress; Details toggles movie/episode watched state, Continue Watching offers Mark watched with Undo. Automatic native completion remains recognized by remaining duration. Sources remain intact.
- Setup: new connections get a first-play guide choosing provider and explaining its controls/requirements. Open the real player as the test; completion is explicit preparation, not a claim the provider works. Existing installations retain current behavior. Settings can reopen the guide. Back cancels without changing preference.
- Recovery: typed catalog errors for invalid credentials, service/rate limits and network failures. App-wide offline/credential notices with Settings or retry; reconnect remounts catalog views and refreshes Home. Never discard credentials automatically.

Tasks: implement shared progress selection and error types; wire Details and watched controls; add setup dialog and recovery UI; add browser regressions for each flow; run unit/browser/build checks. Keep current uncommitted work. No deployment.

Completed all four flows. Independent read-only review caught disabled TV initial focus, selecting previously watched episodes, and Back during setup persistence. TV initial focus now lands on Back, continuation skips watched candidates, and saving temporarily locks cancellation consistently with disabled dialog controls. Recovery events are scoped by client and request path. Watched titles restart native playback.

Validation: 24 unit tests, full 61-test browser suite, production build and whitespace checks. Five new browser cases cover watched persistence/Undo, season restoration and cross-season continuation, safe setup cancellation and native launch, credential/offline recovery, and empty seasons with remote focus. Existing playback regressions were rerun after the final restart adjustment. Device-specific remote behavior and third-party provider availability still require TV testing.
