# Phone persistent pairing: design

> Superseded in part, 2026-11-05: the single-phone decisions below are updated
> by [multi-phone support](../../direct-phone.md). Each phone now has its own
> record, token and sliding expiry, up to eight are remembered, an approval
> keeps its QR challenge valid for the rest of the two-minute window, and
> forget is per phone. The durable-token tradeoff and 30-day lifetime remain.

Design agreed 2026-11-02. The phone remembers an approved pairing across tab
closes and TV app restarts, reconnects silently, and keeps access for 30 days
of inactivity unless either side forgets it.

## Intent

Today a pairing dies in two places. The phone keeps its token in
`sessionStorage`, which disappears when the tab closes. The TV revokes the
session whenever the app is hidden and keeps it only in memory, so a restart
loses it too. Pairing again is the sharpest friction in daily use.

The accepted tradeoff is a durable bearer credential on both devices: anyone
on the same Wi-Fi who holds the token can control the TV while the app runs.
The remedy is explicit Forget/Revoke on either side.

## Goals

- Reconnect silently on opening the phone page when a valid remembered pairing
  exists, with no code and no TV interaction.
- Survive the TV app being paused, hidden and restarted.
- Expire a remembered pairing after 30 days without use, sliding forward on
  each successful connection.
- Forget/Revoke from the phone (existing Disconnect) and from the TV Settings
  screen.
- Pairing a new phone replaces the remembered one.

## Non-goals

- Multiple phones or per-device sessions.
- Token rotation, per-device scopes or a device registry UI.
- TLS, transport encryption or protection from LAN eavesdropping.
- Changing the pairing-code flow or its two-minute expiry.
- Persisting outside the TV's app data directory or the phone's local storage.

## Anti-goals

- Keeping a session after an explicit forget or revoke.
- Reviving an expired record.
- Putting the token in a URL, the journal, logs or `/tv/status`.
- Using `sessionStorage` only, or memory only, for the remembered record.
- Treating a paused TV as an authentication failure.

## Constraints

- Transport remains unencrypted LAN HTTP.
- One phone session at a time; protocol version stays 4.
- The TV stores app data in `DirectoryInfo.Data`; the journal must not include
  the token.
- The phone page is served from the TV at `/`; the token stays in the page's
  storage.
- Hiding the TV app already pauses provider playback and the phone's polling;
  that behavior stays.

## Design

### 1. Phone storage

The phone stores its session token in `localStorage` under the existing key
`cinesphere-session`. On load, if only a `sessionStorage` value exists (an
upgrade from an open tab), it is copied to `localStorage` and the old key is
removed. Opening the page with a stored token starts the session immediately;
a 401 clears the token and shows the pairing form.

A 503 response with `{ "error": "sleeping" }` means the TV app is paused. The
phone keeps its token, shows "The TV app is paused. Open CineSphere on the
TV.", and keeps retrying at the disconnected interval. When the TV resumes,
the next poll succeeds and the phone reconnects without pairing.

Disconnect (the existing phone button) calls `/api/disconnect` and clears
`localStorage`.

### 2. TV session store

A new `PhoneSessionStore` writes one record to
`<app data>/phone-session.json`:

```
{ "token": "<random 48-hex>", "name": "My phone", "lastUsed": 1760000000000 }
```

- Atomic write (temp file then move), bounded size, ignored on read errors.
- A missing, corrupt or expired record is treated as no pairing.
- Expiry is 30 days since `lastUsed`; `lastUsed` slides forward on use, and is
  persisted at most once per hour to avoid constant writes.
- Revoke deletes the record and the in-memory token.
- The file lives in app-private data; the token never enters the journal.

### 3. Session lifecycle

- On construction, `RemoteSession` loads the record. A valid record populates
  `sessionToken` and `phoneName`, so `/tv/status` reports `paired: true` and
  the phone can reconnect immediately after the app starts.
- Approving a pairing creates the token, saves the record, and makes it the
  only remembered phone (a previous token stops working).
- `/api/state`, commands, and catalog requests validate the bearer as today.
  A request from the paired token while the app is paused returns `503
  {"error":"sleeping"}` rather than 401, so the phone does not discard its
  token. The exception is `POST /api/disconnect`: a valid token is always
  honored, even while paused, so the phone can forget the TV at any time. The
  phone keeps its Disconnect control available when it holds a token.
- Pausing keeps the session token, the phone name and the stored record, but
  still performs the rest of today's hide cleanup: pending pairing requests
  are rejected, the challenge is cleared, queued commands and launches are
  discarded, and the queued exit is dropped. Resuming re-enables the session.
- The existing `POST /tv/disconnect` revokes the session and clears the record;
  it is the single TV-side forget path. The TV Settings screen shows a
  **Forget phone** button when `status.paired` is true, calling that endpoint.
  No separate `/tv/forget` endpoint is added.
- Termination leaves the record on disk; the next launch loads it.

### 4. Security display

The TV Settings/onboarding phone area states that a remembered phone keeps
access until forgotten, and that the connection is unencrypted local HTTP.
Revocation is available from both devices. Clearing app data or uninstalling
removes the TV record; clearing browser storage removes the phone token.

## Error and edge cases

- Corrupt or oversized store file: ignored, treated as absent; no crash. A
  later approve overwrites it.
- Expired record on launch: cleared, `paired: false`.
- TV paused past expiry: the next authorized request fails the expiry check
  and returns 401; the phone clears its token and pairs again.
- Phone with a stale token: 401 on the first poll, pairing form.
- Two phones pairing in turn: each approval replaces the record; the previous
  token is invalid.
- App data directory unavailable: pairing still works in memory for the
  session; remembering fails silently and the phone pairs next launch.
- Clock changes: expiry uses the TV's clock; a backwards clock only extends a
  record, a forward jump expires it.
- Provider mode: the session stays valid; behavior is unchanged.

## Testing

- Native session/store cases: record survives a new `RemoteSession`
  (simulated restart); expiry after 30 days; sliding `lastUsed` with hourly
  write throttling; revoke clears the file; a paused app returns 503 for a
  valid token and 401 for an invalid one; approving a second pairing replaces
  the first; a corrupt file is ignored.
- Phone transport: 503 `sleeping` keeps the token and shows the paused
  message; 401 clears it.
- Direct phone tests: a stored `localStorage` token goes straight to connected
  without the pairing form; a reload keeps the connection; Disconnect clears
  the stored token and is still honored while the TV reports a paused state;
  the TV Forget button revokes and the phone returns to pairing.
- Existing suites stay green.

## Decisions made

- 30-day sliding expiry, no absolute cap in v1.
- Silent reconnect; no TV confirmation.
- Phone storage is `localStorage`, migrating an open tab's `sessionStorage`.
- The TV persists one record in app data, atomically, with hourly touch
  writes.
- A paused app answers 503 `sleeping` for everything except a valid
  Disconnect; the phone keeps its token and retries.
- Pausing keeps the session but still performs the hide cleanup (pairing,
  queues, exit).
- `POST /tv/disconnect` is the single revoke path on the TV; the Settings
  Forget button uses it.
- No token rotation or multi-device registry in v1.

## Left to the builder

- Exact store class/interface shape and file permission handling.
- The precise user-facing strings, within the intent above.
- Where the Settings warning is placed and how it is styled.
- Whether the phone shows a distinct reconnect state versus the generic
  disconnected message.
