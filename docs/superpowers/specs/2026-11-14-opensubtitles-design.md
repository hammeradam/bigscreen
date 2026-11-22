# OpenSubtitles in the subtitle menu

Status: approved by user (“do it”); implemented and automatically verified 2026-11-14. Provider/physical-TV acceptance remains pending.

## Intent

Let the viewer find and load subtitles for the current movie or episode from
OpenSubtitles without leaving native playback. The user requested a manual
option alongside existing subtitles, including when there are none.

## Approaches

Manual search was proposed alongside automatic searching when provider tracks
are absent. The user chose an explicit option next to existing subtitle choices.
Use the OpenSubtitles REST API through the existing native host (builder
recommendation); opening the public website would not load results in playback.

## Behavior

- Always enable the native player's Subtitles button and open its subtitle menu.
- Keep Off and available provider or supplied-URL tracks selectable. When there
  are no tracks, show a clear empty state.
- Add **Find on OpenSubtitles** in the same menu, with or without existing tracks.
- Search only on request, using the current TMDB title and, for series, season
  and episode. Offer a language filter, initially the app's language.
- Display results with language and release/file information. Selecting one
  downloads that file and activates it through the player's WebVTT track path.
- Preserve the active subtitles until a replacement loads successfully. Off
  disables any selected track. Closing or backing out restores player focus.
- Show loading, no results, service errors and quota exhaustion in the subtitle
  flow without interrupting the video. Ignore stale requests after title changes.

## Integration and constraints

The native host owns API requests and private credential storage; API credentials
must not enter provider documents, browser storage or diagnostics. Provide setup
for an API key and optional OpenSubtitles account authentication, plus a readable
setup-required state. Do not embed credentials in source. Download only selected
results; bound network time, response size and subtitle conversion. Convert SRT
to WebVTT if needed and render cues as text. Respect API quotas and attribution.

Existing captured subtitles and supplied subtitle URLs remain usable. This scope
covers the app's native player, not controls inside external provider pages.
Automatic searches, automatic downloads and subtitle timing adjustment are out
of scope. Downloaded subtitle content stays session-only for this first version.

## Verification

Add focused native/API fixture checks for search metadata, authentication,
errors and conversion, plus browser checks for existing tracks, no tracks,
manual search, selection, Off, failure recovery and Back/focus. Run the relevant
repository checks and record exact commands/results in an implementation record.
Real OpenSubtitles access and physical TV acceptance require explicit user
sign-off and cannot be inferred from automated tests.
