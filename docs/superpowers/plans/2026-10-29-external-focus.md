# External playback remote focus

Root cause: cross-origin keyboard events cannot bubble into the app, and Samsung TV Web apps explicitly do not support tizenhwkey. Do not invent a platform bridge or forward untrusted provider messages.

Keep external frames display-only for remote navigation: no directional/tab/pointer entry, reclaim accidental programmatic frame focus. Replace Enter player with Watch fullscreen, an app-owned focus surface. Back/OK/directional input reveals app controls; a subsequent Back returns to Details. Native playback remains available for controllable playback. This changes provider interaction deliberately to remove the focus trap; provider autoplay/availability is still external.

Verify both providers, Back from watch mode, Back to Details, directional and Tab navigation excluding frames, accidental iframe focus, hide/reload, and native fallback. Update UI/setup/docs and existing provider tests. Run unit/build/full browser checks. No provider script injection, proxy or device installation.

References: https://developer.samsung.com/smarttv/develop/guides/user-interaction/user-interaction.html (TV Web apps do not support tizenhwkey); https://developer.samsung.com/smarttv/develop/getting-started/quick-start-guide.html (iframe limitations).

Completed. Both provider frames are excluded from remote, Tab and pointer entry; accidental focus returns to app controls. Watch mode has an app-owned focus surface. Hide resets watch mode so Reload receives focus on return. VidSrc requests autoplay because page controls are no longer operable. If a provider requires a click or blocks autoplay, use native playback; no provider availability guarantee is made.

Verification: 25 unit tests and production build pass. Full 65-browser-test suite passed; after the final VidSrc autoplay URL adjustment, all 16 affected provider/focus/playback regressions passed again. Independent review checked focus containment and caught the autoplay requirement. Physical TV verification remains outstanding.
