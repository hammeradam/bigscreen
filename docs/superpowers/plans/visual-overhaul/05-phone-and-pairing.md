# Phase 5 — Phone companion and TV pairing

Start from Phase 2's semantic roles and overlay primitives. Own
`src/phone/` and the TV pairing surfaces in `src/features/phone/`.
Agree with Phase 3 on where the pairing entry point appears in Settings.
Reuse existing connection, browser storage and command behavior.

## 1. Connection and pairing on both screens

- [ ] Map the phone's disconnected, pairing, approval pending, connected,
  sleeping, reconnecting and rejected states. Update
  `src/phone/App.tsx`, `Pairing.tsx`, `ScanCode.tsx`, `PhoneRecovery.tsx`
  and companion styles. Put the trusted-Wi-Fi and unencrypted local HTTP
  disclosure near pairing. Keep the scan action and typed flow usable with
  the keyboard and preserve accessible connection status.
- [ ] Move QR and remembered device management into a dedicated TV view
  through `PhoneRemoteProvider.tsx` and `PhonePairingDialog.tsx`. Keep
  pending approval brief and blocking. Show phone name and comparison code.
  Verify Back rejects a pending request instead of navigating behind it,
  consistent with the existing Direct test. Cover expired or stale codes,
  refresh, approval, rejection, disconnect and forgetting a phone.
- [ ] Preserve the security boundary in existing tests. QR links and TV
  values must not leak into logs, screenshots or exports. Use test pairing
  fixtures and maintain the phone's ability to send secrets without reading
  existing TV field values.

## 2. Remote, playback and device controls

- [ ] Use shared visual roles in `src/phone/phone.css` with touch sizes.
  Give Remote and Browse persistent, clear destinations when connected.
  Preserve cursor and D-pad/touchpad gesture semantics, continuous repeat
  and command ordering. Keep visible alternatives to essential gestures.
- [ ] Update `Playback.tsx`, `NowPlaying.tsx` and `TextEntry.tsx`. Clarify
  playback and unavailable controls. Match title/episode/next copy with
  the player. Keep Submit adjacent during text entry and accessible above
  an open software keyboard. Cover unknown duration and scrub feedback.
- [ ] Keep power confirmation inline in `DeviceControls.tsx`. Use explicit
  Turn off TV wording for confirmation, focus Cancel first, and restore
  the trigger on cancellation or timeout when appropriate. Maintain
  commands and visible volume/mute state.

## 3. Catalog and diagnostics

- [ ] Update `Browse.tsx` and `BrowseDetails.tsx` with shared artwork,
  metadata, episode and action roles. Keep selected season and search
  context on return. Show local cast/switch failures and retries, with
  distinct ready, loading and empty states. Cover My List and Continue
  Watching using the existing Direct host fixtures.
- [ ] Apply the same status, field and alert treatments to
  `Diagnostics.tsx`. Retain redaction and export behavior. Keep the Remote
  usable on older hosts with only partial diagnostics support.
- [ ] Capture portrait widths 320px and 390px plus short landscape,
  larger text and reduced motion. Check 44 CSS px targets, focus,
  keyboard/safe-area clearance and one-handed reach. Verify phone casting,
  reconnect and approval against the Direct host.

## Checks and handoff

```sh
npm run check:types && npm run lint && npm run check:format
npm run test:direct -- tests/direct/phone.spec.ts tests/direct/phone-sleep.spec.ts tests/direct/diagnostics.spec.ts tests/direct/native-contract.spec.ts
npm run test:browser -- tests/browser/phone-commands.spec.ts tests/browser/phone-recovery.spec.ts
npm run build:phone
```

Phase exit requires matched TV and phone pairing captures, usable remote and
Browse layouts in the viewport matrix, and evidence for the existing Direct
command and reconnect flows. Report physical phone/TV checks separately for
Phase 6.
