# Cleaner native viewing

Hide title/controls/timeline after three idle seconds during active playback. Keep controls visible when paused, buffering, errored or finished. Hidden controls leave remote/Tab navigation; focus moves to an app-owned player surface. First arrow/OK reveals controls without activating a hidden button. Media keys keep their action and reveal controls. Back retains existing return-to-details behavior. Pointer movement/click reveals controls and resets the timer. Cleanup listeners/timers on unmount; no external-player changes.

Implement a visibility timer and capture-phase input handler in Player, hide chrome using visibility/opacity, and exclude invisible controls from spatial navigation. Test inactivity, wake without activation, pause/buffering, media input, modal focus and Back using the actual native player. Run relevant browser tests, unit tests and build.

Completed: three-second native chrome timeout, focus surface, reveal-only first arrow/OK, immediate media keys, pointer activity, and pinned pause/buffer/error/end controls. Invisible controls excluded from spatial navigation. Independent read-only review found no actionable regression. Screenshot inspected with chrome fully absent. The new tests await the actual playing/hidden state before testing wake input to avoid a media-event timing race.

Validation: 25 unit tests, 67 browser tests, production build and whitespace check pass. Physical TV validation remains outstanding.
