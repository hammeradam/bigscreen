# CineSphere

CineSphere is a remote-first movie and TV app for Samsung TVs running Tizen 9 or later. Browse the TMDB catalog, save titles, and pick up where you left off. The installable edition, **CineSphere Direct**, serves a phone remote from the TV over your local network.

![CineSphere Home showing the Dune: Part Two spotlight and four Continue Watching cards](docs/screenshots/cinesphere-home.png)

*Home at 1080p, captured from the running app with a sample catalog and viewing history. Artwork from TMDB.*

[Run in a browser](#run-in-a-browser) · [Install on a Samsung TV](#install-on-a-samsung-tv) · [Pair your phone](#pair-your-phone) · [Development checks](#development-checks)

## What you can do

- Discover movies and series on Home, browse by genre and sort order, or search with the remote-friendly on-screen keyboard.
- Open title details for seasons, episodes, cast, collections, and recommendations. Save titles to My List, mark them watched, and resume films or episodes from Continue Watching.
- Play a compatible HTTPS video in CineSphere’s built-in player or choose a supported external provider. Audio tracks, subtitles, and manual quality choices depend on the source. Direct also supports subtitle search via OpenSubtitles with your own API key. [Playback and provider notes](docs/providers.md) · [OpenSubtitles setup](docs/reviews/2026-11-14-opensubtitles.md)
- Use a paired phone as a directional remote, touchpad, or keyboard. You can also browse on the phone and open a title or start playback on the TV. [Phone companion guide](docs/direct-phone.md)

## Run in a browser

Use Node.js **26.5.0** and npm **11.17.0** to match CI. The browser preview runs with Node and npm alone.

```sh
git clone https://github.com/hammeradam/bigscreen.git
cd bigscreen
npm ci
npm run dev
```

1. Open [http://127.0.0.1:5173](http://127.0.0.1:5173).
2. Sign in to TMDB and copy your **API Read Access Token** from [TMDB API settings](https://www.themoviedb.org/settings/api). Paste the long read token into CineSphere’s first-run setup and connect.
3. Use the arrow keys to navigate, **Enter** to select, and **Escape** to go back. Mouse clicks work too.
4. To try your own video, open **Settings**, choose **Native player** as the playback provider, then open a title and select **Play**. Enter a compatible HTTPS video URL and optionally a WebVTT subtitle URL.

TMDB supplies catalog information and artwork. Playback requires a separate media source. The browser preview covers the TV interface and web playback. Phone pairing, TV volume and power, and native provider integration use the Direct host.

## Install on a Samsung TV

**CineSphere Direct** is a sideloaded Tizen package. It targets Tizen 9+ and has been tested on a Samsung QE65S90F running Tizen 9.0. Use the acceptance checklist when trying another model. [Device validation](docs/reviews/2026-10-30-device-validation.md) · [Acceptance checklist](docs/acceptance.md)

1. Install Tizen Studio with the Samsung tooling for TV signing. Create a Samsung certificate profile that includes your TV. Turn on Developer Mode on the TV, allow your computer, and connect over the local network. Confirm the TV appears in `sdb devices`.
2. From the checkout above, install the **.NET 6.0.428 SDK** with the **Samsung Tizen workload 9.0.104**. Put `tizen` and `sdb` on your `PATH`, or point `TIZEN_CLI` and `SDB_CLI` at them. Set `DIRECT_DOTNET` if the Tizen-enabled SDK lives outside `.local/dotnet6` and your `PATH`. [Direct build setup](docs/direct-phone.md#build-and-install) · [Workload installation used in CI](.github/actions/install-dotnet-tools/action.yml)
3. Build, sign, install and launch using your certificate profile.

   ```sh
   npm run build:tv -- --profile YOUR_PROFILE --device YOUR_TV_SERIAL
   ```

   Add `--no-deploy` to build and sign without contacting a TV. Find the signed package and build manifest in `artifacts/tv-update/`. The install command verifies startup and the build ID served by the TV. For updates, keep the same app and signing identity so local settings and viewing history carry over.

For a ready-built development package, look for `CineSphere-Direct-*-dev.tpk` on GitHub Releases. Re-sign it with your Samsung certificate profile before installing it with the Tizen CLI. Releases also contain the web and phone bundles and checksums. [GitHub Releases](https://github.com/hammeradam/bigscreen/releases)

## Pair your phone

1. On CineSphere Direct, choose **Connect phone** in first-run setup or in **Settings**.
2. Connect your phone to the same local network as the TV and scan the QR code. The remote opens in your phone’s browser. If it cannot connect, check that the phone can reach the TV on TCP port **9376**. Guest networks can block access between devices.
3. Enter a name on the phone, request pairing, and approve on the TV after comparing the six-digit codes.
4. Use **Buttons** or **Touchpad** to navigate, or switch to **Browse** for **Open on TV** and **Play on TV**. The TV can remember up to eight phones, which you can remove individually in Settings.

The TV serves the remote directly. Pairing requires no companion install or hosted relay. [Pairing, controls, and troubleshooting](docs/direct-phone.md#pair-a-phone)

## Data and compatibility

Settings, the TMDB token, saved titles and viewing history live in a single local profile on each browser or TV installation. There is no cross-device library sync. A paired phone works with the TV’s profile. The main app runs without a hosted CineSphere backend. Episode reminder delivery uses a separate, optional service. [Reminder service](server/reminders/README.md)

Stream availability, resume, codecs and tracks vary by provider and device. Direct can hand supported HLS and DASH sources to CineSphere’s built-in player. DRM playback and Samsung AVPlay are outside the current feature set. [Provider behavior and limitations](docs/providers.md)

## Development checks

| Command | What it does |
| --- | --- |
| `npm run build` | Type-checks and builds the TV web app into `dist/`. |
| `npm run build:phone` | Builds the phone UI into `dist-phone/`. |
| `npm run build:direct` | Builds both bundles, runs native checks, and creates a development-signed `.tpk` under `artifacts/` without contacting a TV. Requires the Tizen-enabled SDK. |
| `npm test` | Runs the unit and integration tests. |
| `npm run test:browser` | Runs browser tests with sample catalog data. Install Chromium with `npx playwright install chromium`. |
| `npm run test:direct` | Tests the local Direct host and phone UI in the browser. Requires .NET 6 and Playwright Chromium. |
| `npm run check` | Runs types, lint, formatting, unit tests, native checks, and the development, production and Direct browser suites. |

The TV interface and phone companion use React and TypeScript. The C# Tizen host handles the TV WebView, device controls and local phone transport. [TV app](src/features) · [Phone app](src/phone) · [Native host](native/CineSphere.Direct)

The Quality workflow runs automated checks and publishes build artifacts, reusing cached `node_modules` across jobs after the bundle job installs it once. The Release workflow calls the full Quality suite for the tagged commit, packages a stable tag matching the version in `package.json` in the bundle job, verifies the embedded build manifest and SHA-256 checksums, and publishes build-provenance attestations. [Quality workflow](.github/workflows/quality.yml) · [Release workflow](.github/workflows/release.yml) · [Testing guide](docs/testing.md)

## Project status and credits

Open work and pending device checks live in the [backlog](docs/backlog.md). Implementation and verification history live in [completed work](docs/completed-work.md).

CineSphere uses the TMDB API and is not endorsed or certified by TMDB. CleanFrame informed the remote focus and Back behavior. [CleanFrame](https://github.com/nthnclrk/CleanFrame) · [Third-party notices](THIRD_PARTY_NOTICES.md)
