# Playback phase 1

The user authorized persistence of the review and implementation of the proposed first pass: provider-aware Resume, direct native resume and shared external recovery.

Keep React/TypeScript, IndexedDB and Chromium 76 build target. No new dependencies or provider progress protocol. Preserve current in-progress edits.

Only native mode displays Resume based on saved native progress. A saved valid native source launches directly, preserving progress; Continue Watching always chooses native. Missing or invalid sources open the existing editor. Explicit Playback options on Details and Edit source in the native player remain available, including Start over in the editor.

Use one shared web-player shell for VidSrc and Cinezo with thin provider wrappers. Keep existing iframe selectors for regression compatibility. Initial focus stays on Enter player; never move into an iframe on a timer. Stop playback by unmounting the iframe on app hide, focus a reload action, and require explicit reload on return. Show a slow-load hint after 12 seconds and retain Reload and Use native player even when the provider never responds. App owns Back-key handling; provider iframe remote behavior remains unverified.

Alternatives considered: patching Cinezo independently is smaller but duplicates lifecycle behavior; fully replacing playback state is larger than this first pass. Shared shell plus targeted App changes is the selected implementation approach.

Validation: browser tests for provider-aware labels, direct native playback, missing/invalid source fallback, options/start over, both external lifecycles; all existing unit/browser tests and production build.
