# Companion diagnostics

Date: 2026-11-14. Status: approved by user; logs cover both TV and phone.
Open work is tracked in [backlog item 19](../../backlog.md#19-validate-companion-diagnostics-on-phone-and-tv).

## Intent and scope

Add a Diagnostics view to the existing React phone companion so a paired user
can inspect TV playback and phone connection/control failures during a session.
Keep the Remote and Browse flows available.

Show the current TV title/mode, playback provider and transport, stage, reported
video resolution, position/duration, decoded/presented frame counters and last
sample time. Use explicit unavailable/stale labels when data is missing or old;
a released or replaced session must not appear to be the current player. Do
not infer bitrate, codec, frame rate or HDR from resolution or transport.

Show timestamped TV lifecycle/playback events alongside a bounded phone log of
connection changes, command types/outcomes and request failures. Include an
errors-only filter and downloadable JSON report. Keep current and previous TV
runs distinguishable. Log command categories, never typed text, bearer tokens,
request bodies, source URLs or private launch identifiers. Phone logs live only
in memory for the current page session. Do not add remote log uploading.

## Approaches

Recommended implementation choice: reuse the existing bounded CrashJournal
through a paired-phone API endpoint, plus a bounded in-memory phone log. This
preserves the existing diagnostic categories and avoids another TV collector.
A separate persistent logging service would add retention and deployment work
without being needed for local live debugging. Sending full diagnostics over
the existing state stream would enlarge normal remote updates unnecessarily.

## Implementation choices

- Add a GET diagnostics API using the existing phone authentication, expiry,
  active-session and rate-limit rules. Keep `/tv/diagnostics` TV-only.
- Refresh diagnostics while its view is open and the page is visible, roughly
  every two seconds, without overlapping requests. Cancel on close/unmount;
  show refresh failures and keep the last sample clearly marked as stale.
- Reuse the existing TV telemetry cadence and show its actual sample age.
- Keep phone entries bounded (200), include timestamps and controlled event
  categories, and handle repeated polling failures without unbounded noise.
- Render a mobile-friendly facts list and filterable log. Export only the
  bounded diagnostic fields and phone categories; no session credentials.
- Older hosts without the endpoint show a readable unavailable message while
  the remote controls remain usable.

## Verification and acceptance

Exercise authenticated access, unauthenticated/revoked-session rejection,
phone-log bounds and privacy, error filtering, telemetry freshness and released
sessions, refresh cleanup and export. Run relevant unit, native HTTP and phone
browser checks, TypeScript, lint/format and production phone build checks.
Record exact commands/results with the completed implementation. Physical
phone/TV/provider acceptance remains pending explicit user sign-off.
