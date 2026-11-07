# Phone device controls and replacement casting — 2026-11-06

User reported no visible response/error from volume and power, and requested
starting another title while playback is active.

The previous native power API requires the platform-only reboot privilege
([Samsung source](https://github.com/Samsung/TizenFX/blob/master/src/Tizen.System/Device/Power.cs)).
Generic media volume did not establish control of the TV's output audio.
The replacement reads/sets the TV RenderingControl output volume/mute service,
with authorized Samsung remote-key fallback. Testing found the service could
respond from the laptop but reject requests from the app or become unavailable;
volume therefore must not depend on it. This is why remote keys are retained.
The secure remote connection pins the local TV certificate on first use and
remembers its authorization token in app data. Authorization is asynchronous;
no command is sent after a delayed approval until a fresh explicit phone action.
The first attempt asks the user to allow the TV prompt and retry. Physical
support of this remote path is pending user confirmation.

A regression test found the phone discarded the backend's device error message
and substituted a screen-change error. It now preserves the device message and
shows it next to the controls.

Removed provider-mode guards in phone details/library buttons and native command
validation. A cast received while the provider owns the WebView reloads the app
with a bounded, validated one-shot cast marker, which invokes the existing title
resolution/playback controller. Movie, episode and details targets are preserved.
Native playback already uses the app's existing cast controller.

Verification completed:

- `npm run check:types` — exit 0.
- `npm run lint` — exit 0.
- `npm test` — exit 0, 33 files / 176 tests passed.
- `npx playwright test --config playwright.direct.config.ts -g 'browse can replace|browse searches and casts|phone library refreshes|volume|power|refused TV control'`
  — exit 0, 5 browser tests passed. The refused-control regression first failed
  because transport discarded the device message, then passed after the fix.
- `TIZEN_CLI=/Users/hammeradam/tizen-studio/tools/ide/bin/tizen SDB_CLI=/Users/hammeradam/tizen-studio/tools/sdb npm run build:tv -- --connect 192.168.1.87:26101 --device QE65S90FATXXH`
  — exit 0, 837 HTTP integration checks and 29 native policy checks passed;
  web/phone/native builds succeeded with zero native warnings/errors. Signed,
  installed over the existing app, launched, and automated startup/build identity
  verification passed for `e68208ee967b35c7`. These automated endpoint readings
  are not physical-device acceptance.

Physical acceptance is **pending**: volume up/down/mute, TV power off after
remote authorization, and replacement movie/episode casting from a real phone.
No physical-device/provider acceptance is marked passed. Open acceptance stays
in backlog item 1.

## Recheck — 2026-11-07

User confirmed the TV is on. `sdb connect 192.168.1.87:26101` connected;
`sdb devices` lists QE65S90FATXXH as device. Forwarded port 19376 and read
`/tv/status`: app active, native tick age 15 ms, app heartbeat age 62 ms,
remembered phone currently disconnected. RenderingControl reports SOAP 401
Unauthorized, so volume service remains unavailable and remote-key fallback
requires a phone-triggered authorization attempt. `node scripts/release.mjs
verify --manifest artifacts/tv-update/build-manifest.json --url
http://127.0.0.1:19376` exited 0 and verified build e68208ee967b35c7.
No volume/power/provider physical acceptance is inferred from these readings.

## Missing authorization prompt — 2026-11-07

User tapped Volume + and diagnostics confirmed the request reaches the app.
Added read-only remote connection stage reporting and a loopback-only
`POST /tv/device-connect` authorization probe that sends no remote key.
Native connection aborts before authorization with WebSocketException; even
GetBaseException provides no more specific inner error. An external TLS probe
completed HTTP 101 but received no remote event within five seconds. The TV
volume service returns SOAP 401 Unauthorized. Therefore no prompt or working
control is claimed. Next physical configuration check is Samsung Device Connect
Manager access notifications and its device allow/deny list. Backlog item 1
remains open. TV build/deployment script exited 0 with native checks passing;
installed build identity was verified by the script.

## IP Remote enabled — 2026-11-07

User enabled IP Remote. Fresh authorization still aborts before approval.
Fixed a diagnostic retry bug: failed/cancelled authorization tasks are now
replaced instead of reused. Tested a managed TLS/WebSocket upgrade alternative;
it did not resolve the abort and was reverted. External TLS probes also did
not receive an authorization event within five seconds; no physical control
success is claimed. Final `npm run build:tv` with documented TIZEN_CLI/SDB_CLI
and target/connect arguments exited 0, passed 837 HTTP integration checks and
29 native policy checks, installed/launched and verified bd26e615430c8ff4.
The remaining problem is the app-to-TV remote-service connection path; volume
and power remain unresolved under backlog item 1.
