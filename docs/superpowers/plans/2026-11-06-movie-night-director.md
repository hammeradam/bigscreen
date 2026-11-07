# Movie Night Director Implementation Plan

> For agentic workers: use superpowers:executing-plans for inline execution.
> This is a proposed plan, not authorization to implement. The single ordered
> open-work list remains [backlog](../../backlog.md); this document decomposes
> its Movie Night Director entry. Update evidence here as each phase completes.

**Goal:** Let a room choose a film together using private phone ballots and a TV reveal.

**Architecture:** A native host-owned room state machine admits room-scoped guests
and stores ballots. The React TV app generates and freezes a bounded shortlist;
the phone UI polls public room state and submits its own preferences and ballot.
Playback uses the existing TV launch path after explicit host confirmation.

**Tech stack:** React/TypeScript, existing query/cache and storage layers,
C# Direct host/HTTP server, Vitest, native integration harness and Playwright.

**Spec:** [Proposed design](../specs/2026-11-06-movie-night-director-design.md).

## Constraints and decisions

- Eight room guests maximum, separate from the eight remembered remote phones.
- No guest remote-control permission, cloud account, AI dependency or new service.
- Known-runtime movie recommendations fit budget minus break allowance.
- A frozen 3–5-title shortlist; one favorite per admitted guest; explicit host tie-break.
- Host state transitions require revision checks; stale writes return 409.
- Explicit TV confirmation starts playback. Existing setup/source requirements apply.
- Guest/ballot state is ephemeral; restart ends the room, with no hidden persistence.
- Current HTTP cannot promise transport confidentiality. HTTPS remains separate.

## File map

Proposed new files (confirm exact conventions during implementation):
- `src/features/movieNight/model.ts`: shared TS DTOs and validation boundaries.
- `src/features/movieNight/shortlist.ts`: pure eligibility, ordering and reason rules.
- `src/features/movieNight/MovieNightPage.tsx`: TV setup, admission, vote/reveal UI.
- `src/features/movieNight/useMovieNight.ts`: TV room transport and lifecycle.
- `src/phone/components/MovieNight.tsx`: guest invitation, waiting, preference and ballot views.
- `src/phone/core/movieNight.ts`: guest-scoped transport, isolated from remote token storage.
- `src/styles/features-movie-night.css`: TV layout using established design tokens.
- `native/CineSphere.Direct/MovieNight/MovieNightRoom.cs`: locked room state machine.
- `native/CineSphere.Direct/MovieNight/MovieNightRoutes.cs`: scoped HTTP validation and routing.
- `tests/movie-night-shortlist.test.ts`, `native/direct-tests/MovieNightCases.cs`,
  `tests/direct/movie-night.spec.ts`: domain, protocol and multi-client coverage.

Integration points: `src/App.tsx` navigation and launch integration;
`src/phone/App.tsx` invitation routing before remote pairing;
`native/CineSphere.Direct/RemoteServer.cs` bounded route dispatch;
existing native host ports/controller for TV-owned candidate transfer;
native test runner registration and existing phone/TV stylesheets as needed.
Do not add room logic to the generic remote command queue.

## Protocol sketch

Finalize DTOs before UI work. All mutations carry room ID and expected revision.
TV-authorized routes live under `/tv/movie-night`; guest routes under
`/api/movie-night`, with independent authorization checks.

TV operations: create, approve/reject guest, publish candidates, open preferences,
freeze shortlist/open vote, close vote/reveal, resolve tie, remove guest, end.
Guest operations: request admission using invitation, poll admission with a
request-scoped credential, fetch room, replace own preferences, replace own ballot.
TV snapshot includes admission requests and aggregate participation; guest snapshot
includes public state and that guest's own submission. Never serialize all ballots
to guests. Use existing no-store/auth/origin/host conventions on every new route.

Suggested contracts:
- Candidate: `{ type: "movie", id, title, poster?, runtime, genres, reasons }`.
- Preferences: `{ preferredGenres: string[], vetoGenres: string[] }` with bounded arrays.
- Ballot: `{ candidateId, revision }`; server derives guest identity from token.
- Room: `{ id, revision, phase, budgetMinutes, breakMinutes, candidates,
  admittedCount, submittedCount, expiresAt, result? }`.
- Result: aggregate counts, tied candidate IDs and optional host-selected winner.

No guest-supplied URLs or arbitrary playback commands. Use cryptographically
random IDs/tokens; bounded invitation lifetime; hash stored guest credentials if
consistent with existing session conventions. Never log bearer tokens or ballots.

## Delivery phases

### Domain and recommendation rules

- [ ] Write failing Vitest cases for exact budget boundaries, unknown runtime,
  watched filtering, duplicate IDs, absent genres, veto intersection and stable order.
- [ ] Implement `buildShortlist(candidates, constraints, progress): result`, returning
  candidates/reasons or an explicit empty reason. Keep network loading separate.
- [ ] Add bounded catalog enrichment using existing query caching; cancellation and
  partial-fetch failures must leave manual selection available.
- [ ] Run `npx vitest run tests/movie-night-shortlist.test.ts`; record results.

### Room and guest protocol

- [ ] Write native tests before implementation for all state transitions, stale
  revisions, admission, token scope, reconnect, removal, expiry and concurrent ballots.
- [ ] Implement room service with injectable clock, bounded state and deterministic
  counting. Capture candidate snapshot atomically when opening voting.
- [ ] Implement routes and host candidate handover. Keep ordinary paired phones
  subject to explicit room admission; guest credentials never satisfy remote auth.
- [ ] Test each route without authorization, wrong method, malformed/oversized body,
  cross-room token and expired invitation. Test every guest credential against
  remote command, power, pairing, library and TV routes: all must be rejected.
- [ ] Run `npm run test:native`; record commands, counts and results.

### TV host experience

- [ ] Write failing browser cases for setup, empty recommendations, admission,
  shortlist editing, preference conflicts, opening/closing vote, tie/no-ballot states.
- [ ] Add Movie Night navigation and TV page. Restore focus on Back and on updates;
  polling must never steal focus. Show waiting counts without exposing identities' votes.
- [ ] Wire winner confirmation through the existing title launch flow, honoring
  provider mode, current host revision and playback setup/source selection.
- [ ] Test long titles, missing artwork, larger text and reduced motion at 1080p/4K.
- [ ] Run relevant Playwright tests plus `npm run check:types` and `npm run lint`.

### Phone participation and full evening

- [ ] Write multi-context integration tests: two independent guests, one changed
  ballot, reconnect without extra vote, guest rejection/removal and room expiry.
- [ ] Add invitation routing and isolated guest transport; opening a guest invite
  must preserve an existing remote session and must not trigger remote pairing.
- [ ] Implement nickname/admission, preferences, ballot confirmation and revealed
  result. No playback control on guest screens. Hidden tabs pause polling; resume
  refreshes state and handles expiry without silently rejoining.
- [ ] Add full TV → two phones → reveal → confirm launch test using existing mocked
  catalog and test source/provider harness. Test cancellation and TV app restart.
- [ ] Run `npm run test:direct`, phone build and formatting checks; record evidence.

### Release and physical acceptance

- [ ] Run `npm run check`; resolve failures and record exact command results.
- [ ] Build the Direct TV package using existing release scripts and record build ID.
- [ ] With explicit user sign-off, test QR admission and voting on two real phones,
  sleep/reconnect, remote navigation, normal viewing-distance readability and winner
  launch on QE65S90F. Provider launch acceptance must also be explicitly signed off.
- [ ] Move completed implementation out of the open backlog; keep any unsigned
  physical acceptance as a clearly scoped open item. Update this plan with evidence.

## Review focus

- Multiple devices racing admission or ballot changes cannot exceed limits or duplicate votes.
- Phone reconnect after phase change shows current state and never replays a stale ballot.
- Provider mode or external document cannot mutate TV room authority.
- Slow/missing catalog details cannot hang setup or silently override a veto.
- Long titles and live status updates cannot push actions off-screen or steal remote focus.

## Subsequent proposals

Mood matching, remembered group taste and multi-film scheduling need separate
specs after first-release acceptance. Natural-language AI and speech additionally
need explicit cost/privacy/provider decisions and secure-context support.
