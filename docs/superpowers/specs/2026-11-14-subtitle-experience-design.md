# Subtitle selection and discovery

Status: approved 2026-11-14 by user (“implement, show screenshots when done”); implemented and automatically verified. Physical-TV/provider acceptance pending.
Complements the existing OpenSubtitles integration design; does not supersede it.

## Intent

Make choosing and finding subtitles comfortable with a TV remote. Keep the
existing React player, native subtitle transport and OpenSubtitles service.
The user selected improvements to track selection and OpenSubtitles search,
and explicitly requested no build installation.

## Approaches

1. **Focused selection and discovery redesign — selected scope.** Improve
   hierarchy, language selection, feedback and focus using existing playback
   capabilities. This addresses friction without adding new subtitle settings.
2. **Expanded subtitle controls.** Add text appearance and timing adjustment.
   Useful for reading and synchronization, but requires new playback behavior
   and a broader verification scope. Not selected.

## Proposed experience

- Subtitle menu: title/episode context, a clear current-track summary, then
  Off and available tracks as full-width rows. Use checkmarks and pressed
  semantics to distinguish the selected track from remote focus.
- Give an active downloaded OpenSubtitles track its own checked row. Do not
  offer to reload a session download through the provider track transport.
- Separate **Find on OpenSubtitles** from the track list. Keep it available
  when the source supplies no tracks; explain the empty state beside it.
- Search: retain title/episode context and attribution. Show language, the
  explicit Search action, then results; keep account setup secondary.
- Replace the 17-step cycling button with a direct language picker using
  remote-focusable buttons. Preserve Portuguese and Chinese language variants
  when they match supported search codes. Return focus to the language control
  after selection; changing language clears previous results.
- Results: language as readable primary text, release/file information as
  wrapping secondary text. Announce result count and empty results. Distinguish
  searching from loading the selected file, and show errors inline.
- Back returns from language selection to search, from setup to search, from
  search to tracks, and from tracks to the player's subtitle control. Keep
  focus on a usable control during loading and after errors.
- Track selection retains the existing return-to-video behavior. Preserve the
  working subtitle until its replacement is successfully staged. Searches and
  downloads stay explicit; keep cancellation and stale-response protection.

## Constraints and builder decisions

Use the existing theme tokens, buttons, modal and icon family; prioritize
viewing-distance readability and visible remote focus over decoration. Keep
long labels wrapping and lists scrollable without obscuring focused rows.
Appearance, timing, new providers, automatic search/download, native service
changes and build installation are outside this scope. No new dependencies.
Downloaded subtitle persistence retains the current session limitations.

## Verification

Update focused browser checks for direct language selection, language variants,
selected-track presentation, result/loading/error states and Back/focus through
nested screens. Run subtitle preference and stream subtitle regressions,
TypeScript, lint, formatting and production build checks; record exact commands
and results. Do not install the build. Physical-TV and real-provider acceptance
remain open until explicit user sign-off.
