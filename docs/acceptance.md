# TV acceptance checklist

Use this for every authorised update of **CineSphere Direct** on a physical TV.
Desktop unit, browser and native checks are not TV acceptance.

Record one completed copy per update, for example in
`docs/reviews/YYYY-MM-DD-tv-acceptance.md`, and keep the previous signed package
until the new one is accepted.

## Identity

- [ ] Signed artifact: `artifacts/tv-update/CineSphere-Direct-<version>-signed.tpk`
- [ ] Build ID from `artifacts/tv-update/build-manifest.json`:
- [ ] Signed artifact SHA-256:
- [ ] Commit and dirty flag from the manifest:
- [ ] Rollback artifact: `artifacts/rollback/CineSphere-Direct-<version>-signed.tpk`
- [ ] Rollback build ID from `artifacts/rollback/build-manifest.json`:

## Installation

- [ ] `node scripts/release.mjs check-signed --path <signed artifact>` passes.
- [ ] Install used the signed artifact, not the `-dev.tpk` package.
- [ ] The existing app was updated in place, not uninstalled.
- [ ] App launched and the startup health check passed.
- [ ] `node scripts/release.mjs verify --manifest <manifest> --url http://127.0.0.1:19376`
      reported the same build ID as the signed package.

## Observation

- TV model and serial:
- Tizen version:
- Remote, phone remote and pointer mode:
- Startup, browsing, playback and Back:
- Provider behaviour (if the update touched it):
- Known issues or regressions:

## Sign-off

- [ ] The user authorised the update and confirmed the observed behaviour.
- [ ] The new build is accepted, or the rollback artifact was reinstalled.
- [ ] If the build was rejected, record why and keep the rollback copy.
