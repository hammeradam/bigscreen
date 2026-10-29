# Manage Continue Watching

Add a Manage/Done toggle beside the Home shelf. In management mode each card retains Resume and gains a labelled Remove button. Removal deletes only that progress record (episode-specific), persists across reload, and offers Undo for the latest removal until Done or leaving Home. Keep the empty shelf while managing so the last removal remains reversible. Await storage before changing UI; report errors and retain entries on failure. Restore focus to the next remove control or Done; Undo restores focus to the recovered entry. Saved sources and My List remain intact.

Inline controls were chosen over a separate dialog to preserve shelf context; long-press was rejected because it is hard to discover on a remote. This is an implementation choice under the user's request to continue autonomously.

1. Add browser regression for remove, undo, last-entry focus, and reload persistence.
2. Add storage.removeProgress(key), ContinueWatching component, Home integration and management styles.
3. Run targeted browser tests, unit tests and production build; check whitespace.

Completed: management controls, persistent removal, Undo, failure messages and focus recovery. Validation: 21 unit tests, 20 relevant browser tests, production build and whitespace checks pass. Rechecked the removal regression after adjusting card widths and inspected its screenshot. Physical TV validation remains outstanding.
