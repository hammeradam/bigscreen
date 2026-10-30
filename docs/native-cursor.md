# Native cursor player — experimental Tizen 9+ companion

The web app cannot inject clicks into a cross-origin player frame. This companion is a separate .NET/NUI TV application: it owns the remote keys, draws a native cursor, and feeds a native touch into the WebView. This reaches the engine rather than dispatching a JavaScript click on the frame element.

Status: compiles and packages locally; host policy/bounds/key-repeat checks and browser launch/error tests pass. Real input, DRM, codecs, player availability, focus routing and return to CineSphere have **not been validated on a TV**. The private DALi binder entry points can vary by firmware. A successful "tap sent" message confirms submission, not that the provider acted on it. Current target is Tizen 9+ (configured TV model QE65S90F, awaiting confirmation). Older TVs retain the existing web player/native URL player.

## Build

Use .NET SDK 6.0.428 with Samsung Tizen workload 9.0.104. The existing local setup is ignored under `.local/dotnet6`. Elsewhere, set `CURSOR_DOTNET` to the configured SDK's executable:

```sh
CURSOR_DOTNET=/path/to/dotnet sh scripts/build-cursor.sh
```

This runs the host checks and builds `artifacts/CineSphere-Cursor-0.1.0-dev.tpk`. The Tizen SDK uses **default development certificates**, which must be replaced with a valid certificate for the selected retail TV. The script never signs with a personal profile, contacts a TV, or installs anything. `npm run build` still builds the web app independently.

## On the TV

1. Connect the selected developer-mode TV to SDB. Confirm its model, Tizen version and DUID.
2. Re-sign the companion TPK with the Samsung certificate for that TV using the Tizen tooling. Install the companion and the updated CineSphere WGT. Their app IDs are separate: `org.cinesphere.cursor` and `CineSphere.CineSphere`.
3. Open a title's web player in CineSphere and select **Cursor controls**. Only the provider URL is passed through grouped ApplicationControl; no API token or personal state is sent.
4. Arrows move the white pointer; held arrows repeat. OK taps once per press. Back replies to the launch request and exits the companion. Check that CineSphere is shown again; grouped app-control return behavior needs hardware confirmation.
5. Press Play to reload the current page. Hiding the companion clears the WebView to stop external media; resume requires Play. App-control launches load the selected URL afresh.

If the WebView or native tap API is unavailable, the companion reports that failure on its status strip. If the companion is absent, CineSphere leaves the current player open and reports installation is needed.

## Acceptance checks before calling it supported

- Cursor overlays video correctly at the TV's real window resolution; tap center matches cursor center.
- VidSrc Play/Pause, timeline and settings respond to actual taps, including nested cross-origin content.
- Holding OK does not repeatedly toggle playback. Arrows still work after tapping a focused provider control.
- Back remains app-owned after taps and returns to CineSphere. Home retains normal TV behavior.
- Hide while playing stops audio/video and does not auto-resume on return.
- Test network errors, a blocked provider page and native input failure. Confirm a useful status message and working Back.
- A newly launched title replaces the previous page. Unsupported app-control URLs are rejected.

## Attribution and platform references

`NuiNativeTouch.cs` and `NuiLater.cs` adapt MIT-licensed code from [Apps2Samsung/Overscan](https://github.com/Apps2Samsung/Overscan); the complete upstream license is retained beside them and inside the package. Reference revision: `bf9b194c9c3d28574cafaa3294fcda6465da61d0`. The native input path uses private DALi exports via P/Invoke and reads the window HandleRef through reflection, as documented by that implementation. No platform sandbox settings are changed.

- [Samsung NUI WebView](https://samsung.github.io/TizenFX/API9/api/Tizen.NUI.BaseComponents.WebView.html)
- [Samsung ApplicationControl lifecycle](https://developer.samsung.com/smarttv/develop/tizen-net-tv/guides/basics.html)
- [Tizen app-control launch and return](https://github.com/Samsung/tizen-docs/blob/master/docs/application/web/guides/app-management/app-controls.md)

## Device finding — 2026-10-30

The legacy standalone companion’s DALi tap path did not activate controls on the QE65S90F/Tizen 9.0. Use the updated Direct edition for the tested VidSrc input path. Direct reuses one WebView, selects accessible DOM controls through the native API, forwards hover movement and enables hardware video output after load. It does not claim trusted native taps or nested cross-origin control access. See [device validation](reviews/2026-10-30-device-validation.md).
