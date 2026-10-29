# Catalog onboarding and navigation spacing

Replace the shipped starter catalog with a two-step welcome/connect flow. Retain React, local preferences, existing live catalog and playback integrations. Header navigation gets wider horizontal gaps without increased height.

- Welcome explains the catalog connection; Get started leads to account/API instructions and a masked token field with show/hide.
- Link to https://www.themoviedb.org/settings/api and explicitly request API Read Access Token, not the shorter v3 key. Validate using uncached GET /3/authentication before saving; errors retain input and permit retry. No token is persisted on rejected validation.
- No token means no catalog requests or browse header; disconnected users return to setup. Existing saved connections skip setup. Back returns to welcome, then the existing exit dialog.
- Remove runtime sample data and its fallback branches; retain samples solely as mocked API test fixtures. Settings connection changes validate too.
- Verify first-run, empty/rejected/network errors, successful save/reload, disconnect, remote focus, 1080p/4K layout, and existing playback/catalog flows against mock API data.

## Implementation and review

Implemented both screens, uncached validation, persistence and retry, cancellation on Back, wider tab gaps, and test-only TMDB fixtures. Official API guidance verified against https://developer.themoviedb.org/docs/getting-started and https://developer.themoviedb.org/reference/authentication-validate-key.

Independent review identified uncancelled Settings validation and background Home loading stealing focus on other pages. Added regressions, observed both fail, fixed both, and observed both pass. Screens inspected at 1080p, with 4K layout checks and capture. No real credentials used, no physical TV installation.

Final verification: 21 unit tests, 48 browser tests, production build and git diff --check passed. Both setup screens were visually checked, including the 4K connection screen. Production bundle check confirms sample movie titles are absent. Header spacing tests enforce at least 23px between tabs at 1080p (46px at 4K), in addition to vertical focus clearance.
