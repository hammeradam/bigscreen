# Whole-app code-quality review — 2026-11-01

## Assessment and scope

The app has useful foundations: strict TypeScript, small domain helpers, explicit media/episode keys, local persistence, a shared external-player shell, and meaningful browser regressions. The main quality problem is ownership of state and side effects. Navigation, pending playback work, dialogs, persistence and native operations can outlive the screen or session that started them. Splitting files alone will not resolve that.

Review began on 2026-10-31 and completed on 2026-11-01. Reviewed the **current working tree**, including uncommitted changes, against HEAD `0c3f660`: React views and state, catalog/storage, DOM and native input, both native applications, phone/provider scripts, styling, tests, build/package scripts and current documentation. Independent read-only reviews covered UI, data/protocol and native code; their findings were checked and consolidated here. Generated assets, third-party implementation internals, live provider availability and device-wide security were not audited. No production source was changed and no TV was contacted or updated during this review.

This is a proposed improvement specification. It does not approve a rewrite or a new cursor implementation. The implementation sequence is in [the code-quality plan](../superpowers/plans/2026-11-01-code-quality-improvement.md).

> **Status (2026-11-04):** findings CQ-01–CQ-10 were implemented through Tasks 1–10 and the physical acceptance was signed off. Tasks 11–12 remain open in the [ordered backlog](../backlog.md). The WGT edition referenced below was removed on 2026-11-01. File paths in the findings describe the reviewed revision (`0c3f660`) and may have moved since.

## Verified baseline

Environment: Node `26.5.0`, .NET SDK `6.0.428`. Fresh results:

| Check                                         | Result                                            |
| --------------------------------------------- | ------------------------------------------------- |
| `npm test`                                    | 25 unit tests passed                              |
| `npm run build`                               | TypeScript and production bundle passed           |
| `npm run test:browser`                        | 89 browser tests passed                           |
| `npm run test:direct`                         | Six phone/TV-browser tests passed                 |
| Direct native executable                      | 354 integration/policy checks passed              |
| Legacy Cursor native executable               | 29 policy/bounds checks passed                    |
| TypeScript with unused-local/parameter checks | Passed                                            |
| Scoped Prettier check                         | **Failed:** `tests/browser/viewing-flows.spec.ts` |

Five additional temporary browser probes reproduced defects described below. They assert **observed faulty behavior**, not correctness; their success means the reproduction worked. The temporary test file was removed afterward. The probe source and final output are retained locally in ignored `artifacts/quality-review-probes.spec.js` and `artifacts/quality-review-probes.log`.

Passing browser/policy tests do not validate NUI focus, DALi thread affinity, hardware video, WebView callback delivery or physical remote timing. The recent continuous-motion cursor failure and successful rollback remain direct evidence of that gap, not proof of a particular native crash cause.

## Prioritized findings

Priorities: **P1** is a recovery/reliability issue to address early; **P2** is a concrete functional defect or important engineering risk; **P3** is maintainability/reproducibility debt. “Reproduced” means a controlled browser probe demonstrated the behavior. “Source-confirmed” identifies a code path; it does not claim the triggering condition was observed on the physical TV.

### CQ-01 · P1 · A render failure removes the remote recovery path

**Evidence:** [ErrorBoundary](../../src/main.tsx#L21), [App key listener](../../src/App.tsx#L383), [native key bridge](../../native/CineSphere.Direct/Program.cs#L126).

The fallback unmounts App, including its keydown handler, then shows an unfocused Reload button without a focus ID. Direct sends synthetic key events; there is no remaining handler to move focus or translate OK into a click. A corrupted stored `token: null` reproduced the fatal fallback, and host-style Down/OK did not activate recovery. This is not the same failure as a terminated native process.

**Change:** Give fatal recovery its own minimal remote handler and initial focus, independent of App. Validate persisted data as CQ-05 describes so damaged preferences do not create a reload loop.

### CQ-02 · P2 · Pending playback preparation can override subsequent navigation

**Evidence:** [source preparation](../../src/App.tsx#L432), [native resume](../../src/App.tsx#L440), [Direct launch effect](../../src/components/WebPlayer.tsx#L26), [launch request](../../src/lib/cursorPlayer.ts#L16).

`configureNative` and `resumeNative` await storage and then update playback/dialog state without checking whether the user left or requested another title. A delayed real IndexedDB read reproduced Back reaching Home followed by the unwanted Playback source dialog. Provider launches have a related external-effect race: cleanup suppresses an error message but cannot cancel a delayed `/tv/provider` request or an already queued launch.

**Change:** A playback controller owns one active preparation generation, mutually exclusive setup/source/player states and cancellation on Back, navigation, replacement and disposal. The native launch protocol must also own launch identities; a React `active` flag alone cannot undo a queued external side effect.

### CQ-03 · P2 · Concurrent library commands are not idempotent

**Evidence:** [My List command](../../src/App.tsx#L415).

Two saves while the first storage completion is delayed both see the old `savedKeys` and append to the React array. A probe delaying actual transaction-completion callbacks produced two My List cards while IndexedDB correctly contained one record. Similar ownership should be explicit for progress mutations and Undo rather than scattered among callers.

**Change:** Serialize or reject duplicate operations per media key and update state with keyed upserts/removals. Preserve commit-before-UI behavior and visible persistence errors.

### CQ-04 · P2 · Direct transport and command execution lack a complete session contract

**Evidence:** [unbounded fetch wait](../../src/lib/directRemote.ts#L4), [poll loop/batched dispatch](../../src/components/PhoneRemote.tsx#L75), [captured Back history](../../src/App.tsx#L373), [server command routing](../../native/CineSphere.Direct/RemoteServer.cs#L278).

Three related gaps:

- A never-settling Direct request stops the sequential polling loop indefinitely; there is no deadline before scheduling the next poll. A suspension revision does not abort that pending fetch.
- Two Back commands in one legitimate response are dispatched synchronously. A real browser probe confirmed both use the same captured history, so two Back commands pop only one screen.
- Commands carry no host-navigation revision or expiry. A request whose body finishes after app/provider transition is routed using the new mode. For example, an app Enter can become a provider click. The phone's local queue generation cannot revoke an already sent request.

**Change:** Separate a persistent remote controller from its dialog/button; add finite transport deadlines, ordered app-command commits, a host-mode revision and expiry for accepted commands. Keep host app/provider revisions distinct from ordinary React route changes so intentional consecutive Back commands can still execute in order.

### CQ-05 · P2 · Strict TypeScript stops at the I/O boundary

**Evidence:** [raw catalog type](../../src/lib/tmdb.ts#L7), [normalization](../../src/lib/tmdb.ts#L37), [success/cache before decoding](../../src/lib/tmdb.ts#L113), [stored preferences](../../src/lib/storage.ts#L75).

TMDB JSON and IndexedDB records are treated as typed domain objects without runtime decoding. A successful malformed response is cached before endpoint-specific code runs. Invalid numeric fields can later reach `.toFixed()`, and invalid stored fields override defaults. The `token: null` boot failure was reproduced; malformed production TMDB data was not observed.

**Change:** Read `unknown`, use Zod schemas to decode endpoint-specific responses before announcing success or caching, and decode stored records at repository boundaries. Default invalid preference fields individually and skip/quarantine invalid individual records while preserving valid user data. Existing `playerReturn.ts` required-field validation is a useful local model; share schema-backed decoding rather than expanding handwritten validation across boundaries.

### CQ-06 · P2 · Catalog work and retained resources have no complete ownership policy

**Evidence:** [catalog request/cache](../../src/lib/tmdb.ts#L69), [cache writes](../../src/lib/storage.ts#L90), [Details effects](../../src/components/Details.tsx#L75), [appended results](../../src/components/Browse.tsx#L181), [focus scan](../../src/lib/remote.ts#L48).

The client has a network timeout but accepts no caller cancellation and coalesces no identical in-flight requests. Discarded searches can still report global failures. Details' selected season and continuation lookup can concurrently fetch the same season. The recent scan cleanup correctly prevents later season requests after leaving; keep it.

Cache expiry controls freshness, not retention: entries are never pruned. Disposable metadata shares origin quota with durable settings/progress. Browse also renders and retains every loaded card; navigation scans style/geometry for all focusable elements on each arrow. Growth is confirmed; quota exhaustion, degraded TV performance and any connection to freezes require measurement.

**Change:** Use TanStack Query for shared request ownership, signal-aware cancellation and infinite result pages. Separate durable repositories from bounded disposable query persistence, and measure long-session focus/DOM/memory costs before adding rendering windows. Preserve automatic loading, retrying the same page, selection and Back restoration; do not mirror query results into UI stores.

### CQ-07 · P2 · The native host's highest-risk transitions are outside its test boundary

**Evidence:** [native app](../../native/CineSphere.Direct/Program.cs#L50), [unbudgeted queue drain](../../native/CineSphere.Direct/Program.cs#L160), [callbacks](../../native/CineSphere.Direct/Program.cs#L116), [delayed actions](../../native/CineSphere.Direct/Program.cs#L187), [linked test sources](../../native/direct-tests/Direct.Tests.csproj#L1).

`DirectApp` combines lifecycle, native focus, navigation, hardware-video setup, cursor input, evaluation callbacks and timers. Native tests exercise the HTTP server, journal and policies, not this orchestration. Callbacks and one-shot timers have no navigation generation: an old provider A result can update provider B, and an old banner timer can hide a newer error. Draining concurrently replenished queues has no per-tick budget. These are source-confirmed risks, not demonstrated causes of the freezes.

**Change:** Extract a plain .NET host controller behind narrow WebView/scheduler ports, characterize current transition order, then add ownership and work budgets. Keep all NUI work on its owning thread. Do not change cursor timing, repeat acceleration, hardware-video order or the number of WebViews during structural extraction.

### CQ-08 · P2 · Diagnostics miss the provider path and shutdown has incomplete ownership

**Evidence:** [app input tracing](../../native/CineSphere.Direct/Program.cs#L126), [provider commands](../../native/CineSphere.Direct/Program.cs#L207), [health snapshot](../../native/CineSphere.Direct/RemoteServer.cs#L58), [journal flush/dispose](../../native/CineSphere.Direct/CrashJournal.cs#L62), [response write](../../native/CineSphere.Direct/RemoteServer.cs#L345), [one-shot timer](../../native/CineSphere.Cursor/NuiLater.cs#L35).

Provider receipt/focus/evaluation phases are not recorded like app keys. Health samples omit host mode and provider operations; a stale app heartbeat during provider playback is expected. Builds all use version `0.1.0`, and the diagnostic record has no source/artifact identity. This makes regression attribution harder.

The journal's bounded atomic file is a good foundation, but `Dispose` cannot await an existing write because a busy `FlushAsync` returns immediately. Accept-loop tasks are unobserved, response writes have no deadline, and native one-shot timers have no cancellation/disposal handle. Their operational impact has not been reproduced here.

**Change:** Use typed, bounded diagnostic events with mode, navigation/operation IDs and build identity. Retain/observe active background work and cancellation handles; preserve a bounded termination wait and never perform UI calls from journal threads. Keep tokens, URLs, field values and provider page content out of persisted events.

### CQ-09 · P2 · Shadow-root hover events do not reach the host

**Evidence:** [shadow hit testing](../../native/CineSphere.Direct/res/provider-input.js#L6), [move options](../../native/CineSphere.Direct/res/provider-input.js#L33), [click options](../../native/CineSphere.Direct/res/provider-input.js#L90).

The helper descends open shadow roots, but dispatched move events omit `composed: true`. A controlled open-shadow fixture confirmed the helper returns “Cursor moved” while the host's movement listener receives nothing. Click events already opt into composition. This does not prove a specific provider uses the affected structure.

**Change:** Add that browser fixture as a regression and align supported hover propagation. Preserve the explicit same-origin/cross-origin boundary. Treat this independently from continuous cursor animation.

### CQ-10 · P3 · Feature ownership and maintenance tooling have not caught up with the app

**Evidence:** [App state/render ownership](../../src/App.tsx#L83), [Player plus SourceDialog](../../src/components/Player.tsx#L19), [Settings phone DOM slot](../../src/components/Settings.tsx#L114), [global CSS overrides](../../src/styles.css#L1424), [Direct shared-source links](../../native/CineSphere.Direct/CineSphere.Direct.csproj#L3), [build/deploy scripts](../../package.json#L9).

- App owns navigation, connection loading, library commands, setup, source editing and player selection. Playback is split across independent `playback`, `embedded`, `setup`, `sourceDialog` and `nextPlayback` states; Cinezo uses a fake empty native-source URL.
- Phone polling, command execution, pairing state, QR generation and UI live together. A root DOM reference/portal is needed to place its button in Settings; a feature-scoped context can express that ownership directly.
- The global stylesheet mixes tokens, primitives, routes and later overrides. A split should follow feature ownership while preserving the existing cascade and TV scaling.
- Direct compiles legacy private-DALi touch code it does not use because shared helpers live under the legacy app. Keep the licensed legacy path separate from shared policy/scheduling helpers.
- There is no aggregate quality command, lint/Hooks gate or CI workflow. Prettier is installed but unenforced; its audit fails one test file. Existing strict and unused-code TypeScript checks pass.
- Signing/install paths, profile/TV defaults and toolchain paths are machine-specific; `npm run package` also deploys the separate WGT edition. Root `refactor-plan.md` and older roadmap entries describe partially completed work and need status/links rather than another competing generic plan.

**Change:** Organize by feature, with TanStack Store holding shared UI workflows and TanStack Query holding asynchronous read models; add routine checks and explicit edition-specific release commands. Keep React, the native renderer and existing domain helpers.

## Recommended approach and constraints

Recommended: **incremental extraction around verified defects**, with one reviewable behavior or ownership boundary per commit. Formatting-only cleanup would leave the races intact. A framework/router rewrite or new rendering engine would combine too many risks and is not justified by this review.

The library recommendation was revised after discussing the review: use **TanStack Query**, **TanStack Store** (the user's preferred UI-state library) and **Zod**, rather than maintaining custom equivalents. Query owns catalog loading, request sharing, cancellation and infinite pagination; Store owns navigation and playback/dialog state through typed actions and narrow selectors; Zod validates API, storage and Direct JSON. IndexedDB remains authoritative for saved titles, progress, settings and sources. Forms stay local where possible, and query results are not duplicated into Store or route memory. See [Query state ownership](https://tanstack.com/query/latest/docs/framework/react/guides/does-this-replace-client-state), [Store's React adapter](https://tanstack.com/store/latest/docs/framework/react/quick-start) and [Zod](https://zod.dev/).

This replaces the earlier no-new-dependency recommendation. At review time these additions had not been installed or validated in the app; current execution status is tracked in the linked plan. Query's [documented browser baseline](https://tanstack.com/query/latest/docs/framework/react/installation) is Chrome 91+, with transpilation and possible polyfills needed for older engines; the Chrome 76 WGT target requires a packaged compatibility proof. Store and Zod go through the same check. The plan begins with that proof, pins tested versions, and keeps native session/cursor work separate.

- Preserve the existing uncommitted work; create a reviewed checkpoint before implementation, using selective commits rather than staging everything.
- Preserve React 18, TypeScript/Vite, Chromium 76-compatible WGT output, and .NET 6/Tizen 9 Direct behavior. Adopt TanStack Query, TanStack Store and Zod incrementally after a packaged-runtime compatibility proof; do not raise the browser floor implicitly.
- Preserve the single shared WebView, app IDs, signing identity, `http://127.0.0.1:9376` origin/port, existing IndexedDB records, player-return behavior, native focus/keypad settings and current accelerated key-repeat cursor.
- Keep the failed continuous-motion experiment rolled back. Any future smoothing needs a separate proposal and physical-TV evidence.
- Preserve local-first behavior, no bundled catalog, provider restrictions, saved sources, first-play setup, automatic pagination and Back/focus restoration. Settings retains one player selector and its phone control.
- Do not claim that refactoring fixes the native freeze. Native behavior changes require desktop/controller checks **and** a separate physical-TV acceptance record.

## Deferred investigations

Measure catalog growth before choosing virtualization or retention limits for rendered results. Check LAN address refresh on DHCP/interface changes; the server currently snapshots addresses at startup. Add a Details selected-season snapshot for recommendation/web-player Back. Consider a standard native test framework only if the small named-case runner becomes limiting. Unrelated dependency upgrades, new product features, cloud sync, provider stream extraction, a second renderer and automatic updates are outside this plan.
