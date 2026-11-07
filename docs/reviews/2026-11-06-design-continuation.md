# Continuous design iteration — 2026-11-06

Continues the [TV record](2026-11-05-design-iteration.md) and
[mobile record](2026-11-05-mobile-design.md). The user requested ongoing mobile
→ TV → mobile passes until asked to stop. The single ordered open-work entry
remains in [the backlog](../backlog.md); completed passes and evidence live here.
Physical phone/TV/provider acceptance remains unverified.

## Mobile pass 5: catalog results and recovery

Following verified TV card-feedback work, distinguish Trending from Search
results, explain the existing two-character search threshold, improve loading
and empty-state hierarchy, and add a direct retry for catalog failures. Preserve
the query and current APIs. Retry should retain a useful focus context without
opening the mobile keyboard. Verify service-error → retry → results, one-character
trending guidance, enlarged-text layout and existing browse/cast behavior.

The new real-host/static-catalog regression was observed failing because no
Try again action existed after a service error. Implemented query-preserving
retry, explicit Trending/Search headings and result counts, one-character
guidance, a loading status and an intentional empty state. Retry focuses the
existing named catalog region, not the input, to avoid opening the phone keyboard.


Verified mobile pass 5:
- `npm run build:phone`: exit 0.
- `npx playwright test --config artifacts/mobile-design/direct.config.ts --grep "catalog retry"`: 1 passed after the observed missing-retry failure.
- `node artifacts/mobile-design/audit.mjs verify`: 10 viewport/text-size combinations passed.
- `node artifacts/mobile-design/audit.mjs catalog`: empty/error/retry/results passed at 320/390px and 100/200% text; query, focus and contextual count retained. Error-state screenshot inspected.
- `npm run check:types && npm run lint && npm run check:format`: exit 0.
- Read-only catalog feedback review found no issues; hardware acceptance remains open.

## TV pass 6: settings choice clarity

Replace the unattached provider label with a named choice group. Show guidance
for the selected provider, preserving VidSrc's external-page limitations. Give
the language action its visible setting context in its accessible name. Preserve
remote focus IDs, pressed states and persistence. Verify all provider selections,
language changes, focus and settings layout at 1080p/4K with larger text.

The new test first failed on the absent named provider group. After that change,
it exposed a pre-existing focus loss: `disabled={busy}` blurs the selected
preference while saving. The settings commit hook now remembers the originating
control and restores it after saving only if it still exists and focus fell to
the document body. Deliberate navigation is preserved.

Verified TV pass 6:
- `npx playwright test --config artifacts/tv-design-pass2/playwright.config.ts tests/browser/ui-refinement.spec.ts tests/browser/app.spec.ts --grep 'settings|larger text'`: 5 passed, including the observed red-to-green provider/focus regression.
- `node artifacts/tv-design-pass2/audit.mjs settings`: selected-provider state, guidance bounds, language focus and no horizontal overflow passed at 1080p/4K with larger text. Corrected the audit to await saves and assert the pressed state before capture.
- `npm run build && npm run lint && npm run check:format`: exit 0 before the focus-hook change; final checks recorded with the next pass.

## Mobile pass 6: catalog navigation continuity

Opening details currently removes the focused result, and Back removes the
focused return action without restoring it. Preserve the result's identity and
page scroll position, give the details title initial reading focus, and restore
the same result on return. Keep queries and cached results intact. Verify a
scrolled list, repeated open/back and existing casting behavior.

Verified mobile pass 6:
- Regression first failed because the details heading was not focused.
- `npm run build:phone`: exit 0.
- `npx playwright test --config artifacts/mobile-design/direct.config.ts --grep 'catalog details restore|catalog retry|browse opens a movie|browse plays a show'`: 4 passed, including repeated scrolled-list return and real-host movie/episode casting.
- `node artifacts/mobile-design/audit.mjs verify`: 10 viewport/text-scale layouts passed; details screenshot inspected.
- `npm run check:types && npm run lint && npm run check:format`: exit 0 after both pass 6 changes. TV production build also passed after the settings focus fix.
- Read-only settings/navigation review found no issues. Physical acceptance remains open.

## TV pass 7: readable episode viewing state

Episode cards currently express viewing state only through a progress strip; an
unknown duration can even render a full strip. Add explicit Watched/Resume copy,
keep unknown-duration progress honest, and give each action an unambiguous
season/episode name with a separate runtime/state description. Preserve playback
commands and card focus IDs. Verify watched, partial and unknown-duration cases.

Verified TV pass 7:
- Episode regression observed failing because no visible state existed.
- `npx playwright test --config artifacts/tv-design-pass2/playwright.config.ts tests/browser/continue-watching.spec.ts tests/browser/review-fixes.spec.ts tests/browser/ui-refinement.spec.ts`: 20 passed.
- `node artifacts/tv-design-pass2/audit.mjs episodes`: watched, unknown-duration resume and known-duration remaining time passed at 1080p/4K with larger text; screenshot inspected.
- `npm run check:types && npm run lint && npm run check:format && npm run build`: exit 0.

## Mobile pass 7: title and season recovery

Bring the catalog's new recovery language into details: make title/episode loading
visible, provide local retries for title and season failures, and distinguish an
empty season from a request still in flight. Keep selected season and casting
behavior, and retain focus context when retrying.

Verified mobile pass 7:
- New retry regression first failed on the absent Retry title details action.
- `npm run build:phone`: exit 0.
- `npx playwright test --config artifacts/mobile-design/direct.config.ts --grep 'title and season failures|catalog details restore|browse opens a movie|browse plays a show'`: 4 passed; selected-season retries, navigation return and real-host casting preserved.
- `node artifacts/mobile-design/audit.mjs details-recovery`: title/season loading, failures, retries and empty states passed at 320/390px with 100/200% text. Enlarged season error screenshot inspected. The dev server had stopped when the turn resumed; restarted owned ports and reran successfully after an initial connection-refused audit.
- `npm run check:types && npm run lint && npm run check:format`: exit 0.

## TV pass 8: playback setup choice cards

Make the initial player decision easier to scan: three consistent choice cards
with a short explanation, explicit selected check, named group and clearer
two-step progress. Keep existing provider choice, cancellation and save behavior.
Group each step's navigation actions together. Verify native setup flow, all
selections, remote focus and normal/larger-text layouts at 1080p/4K.

Verified TV pass 8:
- After isolating TV's Vite dependency cache from the phone server, the expanded setup regression failed on the missing named choice group (the earlier blank-page failure was 504 Outdated Optimize Dep).
- `npx playwright test --config artifacts/tv-design-pass2/playwright.config.ts tests/browser/viewing-flows.spec.ts tests/browser/review-fixes.spec.ts`: 12 passed.
- `node artifacts/tv-design-pass2/audit.mjs setup`: all player choices, wrapped text and dialog bounds passed at 1080p/4K with normal/larger text; larger-text choice screenshot inspected.
- Corrected audit seeding to preserve changed preferences across reload. The first setup audit timed out because it overwrote playbackSetupComplete. The episode larger-text audit was rerun with this correction (result below).
- `npm run check:types && npm run lint && npm run check:format && npm run build`: exit 0.
- Read-only review of TV/mobile pass 7 and TV pass 8 found no actionable issues.

## Mobile pass 8: power confirmation focus

Polish the existing inline TV-power confirmation: opening it should focus Cancel,
closing or timing out should restore the initiating control when focus would
otherwise be lost, and Escape should cancel. Preserve the six-second expiry and
existing native command behavior. Verify no command is sent by cancellation,
keyboard escape or expiry, and explicit confirmation still sends one command.

Verified mobile pass 8:
- Expanded volume/power regression observed failing because Cancel was not focused.
- `npm run build:phone`: exit 0.
- `npx playwright test --config artifacts/mobile-design/direct.config.ts --grep 'phone adjusts volume'`: 1 passed. Checks Cancel, Escape, six-second timeout, deliberate focus movement preserved, and explicit power command. The deliberate-movement check uses focus instead of dispatching an unrelated volume request while fast-forwarding network timers.
- `node artifacts/mobile-design/audit.mjs verify`: 10 viewport/text-scale layouts passed.
- `npm run check:types && npm run lint && npm run check:format`: exit 0 (final test-only expansion formatted afterward).
- Corrected TV episode audit rerun: `node artifacts/tv-design-pass2/audit.mjs episodes` passed at 1080p/4K with larger text preserved through reload.

## TV pass 9: Continue Watching action feedback

Make managing a shelf explicit: name each watched action with its title/episode,
distinguish removal from marking watched in status and Undo, and add consistent
action icons. Preserve storage, undo mechanics, focus IDs and visible button text.
Verify remove/mark/undo persistence and enlarged-text management layout.

Verified TV pass 9:
- Expanded watched regression failed on the generic action name before implementation.
- `npx playwright test --config artifacts/tv-design-pass2/playwright.config.ts tests/browser/viewing-flows.spec.ts tests/browser/continue-watching.spec.ts`: 11 passed.
- `node artifacts/tv-design-pass2/audit.mjs manage`: title-specific actions, accurate watched/Undo feedback, long-title layout, separated cards and unclipped final action focus passed at 1080p/4K with larger text. Screenshot inspected.
- `npm run check:types && npm run lint && npm run check:format && npm run build`: exit 0 before final spacing refinement; next pass's static checks include it.

## Mobile pass 9: playback time readability

Display long films with an hours clock rather than large minute counts, and give
the seek control/progress indicator human-readable elapsed/total values for
assistive technology. Preserve seconds-based commands and seeking behavior.
Verify short/long durations, narrow enlarged-text layouts and native seeking.

Verified mobile pass 9:
- Unit and Direct clock regressions first failed on 90:00 / 166:00.
- `npx vitest run tests/phone-playback.test.ts`: 6 passed.
- `npm run build:phone`: exit 0.
- `npx playwright test --config artifacts/mobile-design/direct.config.ts --grep 'long playback clocks|phone controls native playback|phone switches between buttons'`: 3 passed, including real native seeking/mute and layout switching.
- `node artifacts/mobile-design/audit.mjs clocks`: long clocks and seek descriptions passed at 320/375/390px with 100/200% text. Enlarged narrow screenshot inspected.
- `npm run check:types && npm run lint && npm run check:format && npm run build`: exit 0, including final TV pass 9 spacing.

## TV pass 10: phone pairing layout resilience

Reserve the QR frame during generation and keep long remembered phone names
inside their rows without displacing Forget. Preserve native pairing/forget
requests and existing focus IDs. Verify the maximum-length name in larger-text
mode through the real host, QR visibility, and normal remembered-phone flows.

Verified TV pass 10:
- The long-name regression first measured Forget extending to x=2014 while the dialog ended at x=1410.
- `npm run build`: exit 0 after the final wrapping fallback.
- `npx playwright test --config artifacts/mobile-design/direct.config.ts --grep 'long remembered phone names|TV forgets a remembered|two phones share'`: 3 passed.
- After adding 4K coverage and success captures, `npx playwright test --config artifacts/mobile-design/direct.config.ts --grep 'long remembered phone names'`: 2 passed, both larger-text 1080p/4K. Screenshot inspected; QR and Forget fit the modal.
- `npm run check:types && npm run lint && npm run check:format`: exit 0 before the final CSS fallback (production build and focused cases passed afterward).

## Mobile pass 10: retain Browse when using the remote

Switching to Remote currently unmounts Browse, losing the query, loaded results
and open details. Mount Browse on its first visit and retain it while connected,
using hidden surfaces for view changes. Preserve initial lazy loading, existing
IDs/commands, and disconnection teardown. Verify details/search survive a round
trip through Remote and existing control layouts still work.

Verified mobile pass 10:
- Regression first failed because the open title disappeared after switching views.
- `npm run build:phone`: exit 0.
- `npx playwright test --config artifacts/mobile-design/direct.config.ts --grep 'switching to Remote preserves|phone switches between buttons|phone controls native playback|catalog details restore|browse opens a movie'`: 5 passed, including retained query/details, real-host casting/playback and control layout switching.
- `node artifacts/mobile-design/audit.mjs verify`: 10 viewport/text-scale layouts passed.
- `npm run check:types && npm run lint && npm run check:format`: exit 0.

## TV pass 11: partial and empty home catalog

A home catalog with series but no films currently shows No titles available and
hides its series collection. Use a series spotlight fallback with accurate
labels, omit empty shelves, and give a truly empty catalog a refresh action.
Restore spotlight focus after an explicitly requested refresh if the focused
action disappears, without overriding deliberate navigation.

Verified TV pass 11:
- Partial/empty catalog regressions failed before implementation. A follow-up initial-focus assertion also failed, exposing fallback to the header; route focus now selects the available home action.
- `npx playwright test --config artifacts/tv-design-pass2/playwright.config.ts tests/browser/ui-refinement.spec.ts tests/browser/viewing-flows.spec.ts`: 21 passed, including explicit refresh focus and deliberate header focus preserved.
- `node artifacts/tv-design-pass2/audit.mjs home-fallback`: partial/empty catalog actions passed at 1080p/4K with larger text; screenshot inspected.
- `npm run check:types && npm run lint && npm run check:format && npm run build`: exit 0 after the initial-focus change.
- Read-only review of mobile 8–10 and TV 9–10 found no actionable issues.

## Mobile pass 11: one primary playback action

Replace simultaneous Play/Pause choices with one prominent action reflecting
the TV's reported playback state. Preserve play/pause commands, DOM control
stability, focus and secondary seek/mute actions. Verify state changes in place,
real native playback and thumb reach/enlarged-text layouts. Broader TV browser
regression verification is running after the accumulated route/layout changes.

Verified mobile pass 11:
- Regression first failed because Play remained visible while the TV was playing.
- `npm run build:phone`: exit 0.
- `npx playwright test --config artifacts/mobile-design/direct.config.ts --grep 'primary playback action follows|phone controls native playback|long playback clocks|switching to Remote preserves'`: 4 passed. The single button changes action in place, retains focus, and preserves real native playback/seek/mute.
- `node artifacts/mobile-design/audit.mjs priority`: Pause initially visible at 375×667 and 390×844; pause/seek/navigation commands preserved. Success screenshot inspected.
- `node artifacts/mobile-design/audit.mjs verify`: 10 viewport/text-scale layouts passed.
- Static checks first caught unsupported Array.at in the new test under the project's older library target; replaced it with indexed access. `npm run check:types && npm run lint && npm run check:format`: exit 0 afterward.

## Cross-pass regression verification and continuation

- `npx playwright test --config artifacts/tv-design-pass2/playwright.config.ts --workers=3 --grep-invert 'home renders cleanly'`: **133 passed (1.1m)**. Includes route/focus restoration, source dialogs, playback, provider fallbacks, library, catalog pagination, 1080p/4K and all new TV refinements. The existing test hard-coded to production preview port 4173 was excluded from this owned port 5473 run; production build was verified separately above.
- Physical phone/TV/provider acceptance remains open; no sign-off inferred.
- The persistent goal reported `usageLimited` after mobile pass 11. This is a usage boundary, not completion of the user's continuous objective. No further design implementation started after that result.
- Completed this continuation through TV pass 11 and mobile pass 11. Next surface is **TV**: inspect remaining end-of-playback and source-dialog layouts, then return to mobile after a verified pass. The single open-work entry remains in the backlog.
- Owned phone/TV Vite servers on 5373/5473 stopped with expected SIGINT exit 130; unrelated servers and native work are untouched.


## Continuation after allowance clarification

The user confirmed 67% usage remains and directed continuation. The stored
`usageLimited` status was incorrectly treated as the current available allowance;
resume the authorized design work without creating a competing goal or backlog.

## TV pass 12: playback dialog hierarchy

Clarify recovery and end-of-playback decisions with a clear primary action,
consistent secondary action rows, and a compact Up next preview with episode
context. Keep countdown cancellation, playback/source callbacks and focus IDs.
Verify configured-next flow, cancellation, replay, error recovery and 1080p/4K
larger-text layout.

Verified TV pass 12:
- Expanded configured-next regression first failed on the absent named Up next region.
- `npx playwright test --config artifacts/tv-design-pass2/playwright.config.ts tests/browser/app.spec.ts tests/browser/review-fixes.spec.ts tests/browser/cleaner-viewing.spec.ts --grep-invert 'home renders cleanly'`: 21 passed.
- `node artifacts/tv-design-pass2/audit.mjs playback-dialogs`: next/countdown, replay and recovery passed at 1080p/4K with larger text and a long episode title. Visual inspection caught inherited player SVG sizing flattening the heading icon; increased scoped specificity, added a square-icon assertion, reran successfully and inspected the corrected screenshot.
- `npm run check:types && npm run lint && npm run check:format && npm run build`: exit 0 after that correction.

## Mobile pass 12: text-entry clarity

Hide irrelevant Previous/Next controls for a single TV field, let Submit fill
the action row, and place live-typing guidance beside its input. Use URL input
semantics when the TV field is a URL, preserving secret masking, IDs, live
commands, field switching and the explicit replacement recovery action. Verify
single/multiple fields, native typing and enlarged-text layouts.

Verified mobile pass 12:
- Native search regression first failed because irrelevant Next field remained visible.
- `npm run build:phone`: exit 0.
- `npx playwright test --config artifacts/mobile-design/direct.config.ts --grep 'real LAN server pairs by TV approval|live typing sends|onboarding token'`: 2 passed (single-field real-host search, multi-field live insert/backspace/submit and URL semantics).
- `npx playwright test --config artifacts/mobile-design/direct.config.ts --grep 'phone can pair during first-run setup'`: 1 passed, preserving token entry and secret masking.
- `node artifacts/mobile-design/audit.mjs text-entry`: single Submit width, multiple fields, URL type and secret masking passed at 320/390px with 100/200% text; screenshot inspected.
- `node artifacts/mobile-design/audit.mjs verify`: 10 viewport/text-scale layouts passed.
- `npm run check:types && npm run lint && npm run check:format`: exit 0.

## TV pass 13: on-screen keyboard mode clarity

Replace the cryptic accented-key toggle with a consistently named Accents toggle,
explicit pressed/check state, and a named character group. Keep key IDs, current
query, mode persistence and remote navigation. Verify changing mode, search and
returning to an accented keyboard.

Verified TV pass 13:
- Expanded typed-search regression failed on the absent named Accents toggle before implementation.
- `npx playwright test --config artifacts/tv-design-pass2/playwright.config.ts tests/browser/ui-refinement.spec.ts tests/browser/remember-place.spec.ts`: 21 passed, including accented keyboard state and navigation persistence.
- `node artifacts/tv-design-pass2/audit.mjs keyboard-mode`: pressed/check states, accented input and query retention passed at 1080p/4K with larger text; screenshot inspected.
- `npm run check:types && npm run lint && npm run check:format && npm run build`: exit 0.

## Requested before/after review

The user asked to show before/after images from the beginning once this round
finishes. TV pass 13 finishes the current round; stop new implementation while
preparing the comparison. Use the original baseline PNGs in artifacts/design
and artifacts/mobile-design, and freshly capture matching current views. Do not
reconstruct or alter the original Before captures. Next design surface after
this review is mobile.

Verified comparison delivery:
- `node artifacts/tv-design-pass2/comparison.mjs`: matching current home/settings/search captures passed at 1920×1080 with normal text and Cinezo selected, matching the original settings preference.
- `node artifacts/mobile-design/audit.mjs comparison`: current remote/playback/text/provider/catalog/details/pairing captured at the original 390px width.
- Original baseline PNGs from the first TV/mobile design passes are reused unchanged. Mobile playback/remote/catalog and TV home/settings/search make six before/after pairs. Artwork completion and latency can vary between captures.
- `node artifacts/comparison/verify-viewer.mjs`: all 12 images loaded; six view selections and no horizontal overflow at 390/728px; two full-page comparison PNGs exported.
- `html_preview`: mobile playback and TV settings comparisons inspected, no console messages.
- `artifacts/comparison/before-after.html` provides the interactive viewer. `before-after-images.zip` contains all twelve full-resolution original/current images, the portable viewer, two comparison PNGs and SHA-256 capture manifest.
- No further implementation started after the user requested this end-of-round comparison. Next surface: mobile, inspect active text-entry reachability. Physical device acceptance remains open.


## Mobile pass 13 — active text-entry reachability

Completed 2026-11-06. Active text entry now precedes the full remote pad in
DOM and visual order. Submit sits beside the text input, before optional field
navigation and recovery controls. The existing responsive button styling and
reduced-motion rules remain in use; text insertion, replacement, field selection
and submit commands retain their existing behavior. No automatic focus or
keyboard opening is introduced.

Verification:
- `npm run build:phone`: exit 0.
- `npx playwright test --config playwright.direct.config.ts tests/direct/phone.spec.ts --grep 'text entry stays|live typing|real LAN server pairs'`: 4 passed.
  Includes the real host pairing/search/Back flow, insert/backspace/field/submit
  behavior, and short viewports of 390×340 and 844×220 with reduced motion.
  The new tests confirm input/Submit alignment and reachability, no horizontal
  overflow, text entry before remote navigation, submit dispatch and field changes.
- `npm run check:types`: exit 0.
- `npm run lint`: exit 0.
- `npm run check:format`: exit 0; all matched files formatted.
- `git diff --check`: exit 0.

Short browser viewports approximate available keyboard space; they do not
validate an actual iOS/Android keyboard or its visual viewport behavior.
Physical phone acceptance remains pending explicit user sign-off. Next design
surface: TV.


## TV pass 14 — readable Continue Watching undo feedback

Implementation: moved removal/mark-watched feedback and Undo into a separate
wrapping row beneath the shelf heading. Long title feedback now wraps instead
of truncating and no longer competes with the heading and Manage button.
Undo retains its command, accessible name and focus restoration behavior.

Verification completed:
- `npx playwright test tests/browser/continue-watching.spec.ts --workers=1`: 5 passed, including long-title wrapping with larger text, Undo focus restoration, persisted removal, and episode playback descriptions. Playwright's production server setup also ran `npm run build` successfully.
- `npm run check:types`: exit 0.
- `npm run lint`: exit 0.
- `npm run check:format`: exit 0; all matched files formatted.
- `git diff --check`: exit 0.
The initial new test assumed computed line-height was numeric; the browser
returned `normal`. The corrected geometry assertion uses font size and passed.
Next design surface: mobile.
Physical TV acceptance remains pending user sign-off.


## Mobile pass 14 — library play feedback

Library Play actions now have title-specific accessible names, including season
and episode for Continue Watching entries. Local live status reports sending,
accepted launch requests, and failures with a retry prompt. Collection changes
clear stale feedback. Existing cast commands and provider restrictions remain.
Verification completed:
- `npm run build:phone`: exit 0.
- `npx playwright test --config playwright.direct.config.ts tests/direct/phone.spec.ts --grep 'phone library refreshes'`: 1 passed; covers title/episode accessible names, success feedback, rejected command feedback, retry, refresh and empty states.
- Broader `--grep 'browse|phone library refreshes'` run: six existing browse tests passed; the new test initially failed because a 400 response disconnects the command queue. The final regression uses a recoverable 409 screen-change rejection and passes retry.
- `npm run check:types`, `npm run lint`, `npm run check:format`, and `git diff --check`: exit 0.
Physical phone/TV acceptance remains pending. Next design surface: TV.
