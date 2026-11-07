# Phone QR camera scanner

Date: 2026-11-07. Status: implemented and merged (commit `647a103`).

## Goal

Add an in-app QR reader to the phone companion so a phone that is already
showing the remote can read the TV's pairing code with its camera, instead of
leaving the app to use the system camera.

## Constraint

The phone UI is served over plain local HTTP. Mobile browsers refuse live
camera streams (`getUserMedia`) outside a secure context, and HTTPS is out of
scope for now. The scanner therefore uses the native camera through
`<input type="file" accept="image/*" capture="environment">`, then decodes the
captured photo in the page. On a desktop browser the same input opens a file
picker, which also gives the automated test a real path through the decoder.

This branch is based on `main` at `08a4317`; it does not include the uncommitted
phone design work in the original checkout.

## Approach

- Extract the 48-character pairing challenge from the QR payload. The payload
  is the TV's `http://<address>:9376/#pair=<challenge>` URL; a bare challenge
  is also accepted.
- Decode the photo with `jsqr` after drawing it to a canvas. No server or
  protocol changes: the existing `POST /api/pair` already takes the challenge.
- Show the scanner only on the pairing screen, where no session exists. A
  successful scan fills the challenge and enables **Request connection**; the
  user still confirms the six-digit code on the TV.
- A code from another TV is accepted locally but rejected by the current TV's
  `/api/pair`, which matches the existing stale-code behaviour.

## Checklist

- [x] RED: unit tests for `parsePairingCode` fail for the missing export.
      Run: `npm test -- tests/phone-pairing.test.ts` — 7 failed with
      `TypeError: parsePairingCode is not a function`.
- [x] GREEN: implement `parsePairingCode` in `src/phone/core/pairing.ts`.
      Run: same command — 7 passed.
- [x] RED: Playwright scanner test fails before the UI exists.
      Run: Direct Playwright `-g "in-app camera"` — 1 failed, timed out
      waiting for `#scan-code-input`.
- [x] GREEN: add `jsqr` (`^1.4.0`), `src/phone/core/qr.ts`, `ScanCode.tsx`,
      wire `useRemote.acceptCode`, and render it in `Pairing.tsx`.
      Run: same Playwright filter — 1 passed (1.9 s).
- [x] Run project checks. Evidence below.
- [x] Run the Direct Playwright phone suite (with `DOTNET_BIN` pointing at the
      original checkout's `.local/dotnet6/dotnet`). Two tests fail, both
      reproduced on unmodified `HEAD`, so they are not caused by this change.
- [x] Update `docs/direct-phone.md` and `docs/direct-phone-ideas.md`; record
      evidence here.

## Evidence

| Step | Command | Result |
| --- | --- | --- |
| Baseline | `npm test` | 33 files, 173 tests passed |
| Unit tests | `npm test` | 34 files, 180 tests passed |
| Types | `npm run check:types` | passed |
| Lint | `npm run lint` | passed, 0 warnings |
| Format | `npm run check:format` | passed |
| TV build | `npm run build` | passed |
| Phone build | `npm run build:phone` | passed; initial JS 181.88 kB (59.63 kB gzip), `jsQR` chunk loaded on demand 129.98 kB (47.50 kB gzip) |
| Scanner e2e | `npx playwright test --config playwright.direct.config.ts -g "in-app camera"` | 1 passed |
| Direct phone suite | `npx playwright test --config playwright.direct.config.ts tests/direct/phone.spec.ts` | 42 passed, 2 failed |
| TV browser suite | `npm run test:browser` | 119 passed, 1 failed |

The two Direct-suite failures are:

- `phone controls native playback and TV mute UI stays in sync`
- `catalog retry keeps the search and explains one-character trending results`

Both were rerun with this branch's changes stashed and rebuilt at `HEAD`, and
both failed the same way. They are pre-existing failures in this checkout's
base commit.

The TV browser failure was `catalog limits records catalog limits at 2×`
(expected 20 cards, received 40 in the parallel run). It passed when rerun
alone, so it is a parallel-run flake and unrelated to the phone code.

## Merge

Merged on 2026-11-07 into the primary checkout:

- `feat/show-progress-reminders` fast-forwarded `08a4317 → 647a103`; `main` was
  fast-forwarded to `647a103` as well.
- One conflict, in `src/phone/components/Pairing.tsx`: the uncommitted phone
  design header was kept and `<ScanCode onCode={onCode} />` was added above the
  name field. `src/phone/App.tsx`, `src/phone/phone.css` and
  `tests/direct/phone.spec.ts` auto-merged.
- `npm install` added `jsqr` to `node_modules`.

Post-merge evidence on the combined tree (uncommitted phone design and show
work included):

| Step | Command | Result |
| --- | --- | --- |
| Unit tests | `npm test` | 36 files, 196 tests passed |
| Types | `npm run check:types` | passed |
| Lint | `npm run lint` | passed |
| Format | `npm run check:format` | passed |
| TV build | `npm run build` | passed |
| Phone build | `npm run build:phone` | passed; `jsQR` remains a separate 129.98 kB chunk |
| Scanner e2e | `npx playwright test --config playwright.direct.config.ts -g "in-app camera"` | 1 passed |
| Direct phone suite | `npx playwright test --config playwright.direct.config.ts tests/direct/phone.spec.ts` | 55 passed, 1 failed |

The remaining failure is `browse plays a show episode on the TV through the real
host`, part of the uncommitted show-playback work. It fails when rerun alone and
the scanner touches no code on its path, so it is not caused by this merge.
