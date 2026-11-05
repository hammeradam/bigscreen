# CineSphere Code Quality Improvement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Improve reliability and organization by giving asynchronous work, persisted data, navigation and native operations explicit owners and testable boundaries.

**Architecture:** Refactor incrementally around reproduced defects. TanStack Query owns asynchronous read models and catalog caching; TanStack Store owns shared UI workflows; IndexedDB repositories remain authoritative for durable user data. Use Zod at I/O boundaries, keep domain commands in feature-owned controllers, and isolate native host orchestration from NUI adapters.

**Tech Stack:** React 18, TypeScript, Vite; installed libraries: `@tanstack/react-query`, `@tanstack/react-query-persist-client`, `@tanstack/react-store` and `zod`; Vitest/fake IndexedDB, Playwright, C#/.NET 6, Tizen NUI, existing shell/Python packaging. Baseline toolchain: Node 26.5.0 and .NET SDK 6.0.428. Pinned Query packages: 5.105.0; Store: 0.11.2; Zod: 4.6.7. Desktop, production-IIFE and package builds are verified; physical/runtime acceptance was signed off on 2026-11-04.

**Spec:** [2026-11-01 whole-app code-quality review](../../reviews/2026-11-01-code-quality-review.md). Finding IDs below refer to that document. Execution is on `codex/code-quality-improvements`. Tasks 1–10 are implemented and desktop-verified, and the remaining physical acceptance was signed off on 2026-11-04. Tasks 11–12 remain open in the [ordered backlog](../../backlog.md). See [the compatibility record](../../reviews/library-compatibility.md).

## Global Constraints

- Preserve the existing uncommitted work; create a reviewed checkpoint before implementation, using selective commits rather than staging everything.
- Preserve React 18, TypeScript/Vite, the Chromium 76 web bundle and .NET 6/Tizen 9 Direct behavior. The WGT edition was removed on 2026-11-01, so WGT/older-host references below are historical. Adopt TanStack Query, TanStack Store and Zod incrementally after a packaged-runtime compatibility proof; do not raise the browser floor implicitly.
- Preserve the single shared WebView, app IDs, signing identity, `http://127.0.0.1:9376` origin/port, existing IndexedDB records, player-return behavior, native focus/keypad settings and current accelerated key-repeat cursor.
- Keep the failed continuous-motion experiment rolled back. Any future smoothing needs a separate proposal and physical-TV evidence.
- Preserve local-first behavior, no bundled catalog, provider restrictions, saved sources, first-play setup, automatic pagination and Back/focus restoration. Settings retains one player selector and its phone control.
- Do not claim that refactoring fixes the native freeze. Native behavior changes require desktop/controller checks **and** a separate physical-TV acceptance record.
- Do not mix extraction, broad reformatting and interaction changes in one commit. Keep third-party notices for code that remains. The legacy Cursor companion was removed on 2026-11-01 by product decision because Direct is the supported QE65S90F path.
- Native UI calls remain on the NUI owner thread. Diagnostic background workers may read plain snapshots and write files, but may not touch WebViews, timers or views.
- Every task ends with relevant checks and a selective commit. Tests must exercise observable contracts, not source-text matches or copies of the implementation.

## Review Focus

1. Back, tab changes and a newer Play while source reads or provider launches are pending must invalidate the earlier operation — Tasks 3 and 8.
2. Malformed stored records and malformed successful/cached metadata must not destroy valid user data or leave remote recovery inaccessible — Tasks 2 and 5.
3. Batched Back/Enter commands and requests crossing app/provider boundaries must execute in order against the intended host session — Task 8.
4. Provider A callbacks, deferred banners and in-progress diagnostic writes completing after navigation/shutdown must not affect provider B or hold shutdown indefinitely — Task 7.
5. Long lists, partial final rows, list errors and Back restoration at 1080p/4K must preserve selection with bounded rendering and correct prefetch — Tasks 10 and 11.

## Library choices and state ownership

The original dependency-avoidance recommendation was too conservative. Use established libraries for their core responsibilities rather than building a second query engine or subscription system. TanStack Store is the selected UI-state library, as requested; Zustand is not part of this plan.

- **TanStack Query:** TMDB queries, shared request/cache ownership, infinite result pages, and read projections of local repositories. Query functions consume their `AbortSignal`; domain mutations still need explicit per-key guards and commit-before-UI semantics. See [Query's distinction between asynchronous and client state](https://tanstack.com/query/latest/docs/framework/react/guides/does-this-replace-client-state) and [cancellation](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation).
- **TanStack Store:** Small typed stores for navigation/history and the playback/dialog workflow, using feature actions and narrow React selectors. The current [React quick start](https://tanstack.com/store/latest/docs/framework/react/quick-start) uses `createStore` and `useSelector`; confirm those exports against the pinned release. Keep transient form input local to components and mutable command resources such as abort controllers outside UI snapshots.
- **Zod:** Schemas for API responses, stored records and Direct JSON, with inferred types and existing decoder facades. Follow [Zod's runtime validation model](https://zod.dev/); do not repeat schema fields in parallel handwritten DTOs without a domain transformation.
- **IndexedDB:** Settings, saved titles, progress and sources remain durable truth. Query snapshots are projections; catalog persistence is disposable. Never mirror query results into TanStack Store, `ViewMemory` or separate React arrays.
- **Existing domain/native code:** Media keys, provider policies, remote sequencing, launch cancellation and NUI lifecycle remain explicit app contracts. Libraries do not fix these races or establish the cause of a native freeze.

Query currently documents a Chrome 91+ browser baseline and requires transpilation, possibly polyfills, for older engines. Our Chrome 76 output therefore needs a real compatibility check, not just a successful TypeScript build. See [Query installation requirements](https://tanstack.com/query/latest/docs/framework/react/installation).

## File responsibilities and proposed layout

Paths below are destinations, not a request for an immediate mass move. Tasks introduce their own boundaries first; Task 10 performs the remaining feature moves.

```text
src/
  App.tsx                       # composition and top-level view selection
  app/
    store.ts                    # app-scoped store construction and lifetimes
    navigation.ts               # TanStack navigation store and domain actions
    useNavigation.ts            # narrow navigation selectors and action facade
    useLibrary.ts               # Query-backed repository reads and keyed commands
    FatalRecovery.tsx           # remote-operable recovery outside App lifecycle
  features/
    home/HomePage.tsx
    library/MyListPage.tsx
    catalog/{Browse,Search,Details}.tsx
    catalog/{queries,useCatalogPages,useSeriesContinuation}.ts
    playback/{session,store,capabilities,usePlaybackController}.ts
    playback/{NativePlayer,SourceDialog,WebPlayer,PlaybackSetup}.tsx
    phone/controller.ts
    phone/PhoneRemoteProvider.tsx
    phone/{PhoneConnectButton,PhonePairingDialog}.tsx
    settings/Settings.tsx
  data/
    {schemas,decoders,repositories}.ts
    {queryClient,library,catalogTransport,catalogPersistence}.ts
  platform/
    {runtime,directTransport,directProtocol}.ts
  lib/                          # retain small pure helpers and compatibility facades
  styles/{tokens,base,controls}.css
native/
  shared/{CursorPolicy,PressLatch}.cs
  CineSphere.Direct/
    Program.cs                  # NUI composition/lifecycle adapter
    Host/{HostController,HostState,HostPorts}.cs
    Host/{HostDiagnostics,NuiScheduler}.cs
    Remote/{RemoteSession,RemoteProtocol}.cs
    RemoteServer.cs             # HTTP transport, assets, request limits
```

Feature-local styles live next to their owning view. Keep public helper facades until all consumers have moved, then remove the unused facade in the same task that finishes the migration.

## Phase 0 — Prove library compatibility

### Task 0: Establish the production library baseline

**Files:** `package.json`, lockfile, `vite.config.ts`, `src/main.tsx`; new `src/data/queryClient.ts`, `src/app/store.ts`, `tests/library-compatibility.test.ts`, `docs/reviews/library-compatibility.md`.

**Interfaces:** `createAppQueryClient(): QueryClient` provides one client per app lifecycle and a fresh client per test; `AppProviders({ children }: { children: ReactNode })` in `main.tsx` owns that client and app-scoped store lifetimes. No catalog or navigation behavior is migrated in this task.

- [x] Build a minimal production probe exercising a Query fetch/cancellation, a TanStack Store selector update and Zod parsing. Pin mutually compatible releases with React 18 and record actual exports, dependencies, bundle-size delta and required built-ins.
- [x] Run the probe through the real IIFE/Chrome 76 build and packaging paths. Transpile dependency code and add only demonstrated runtime polyfills; a build target does not supply missing browser APIs. Add the narrow production bootstrap and keep existing views working.
- [x] Verify the packaged probe on each supported runtime. Direct on the target TV is now the only supported runtime: the WGT edition and its Chrome 76-compatible host were removed on 2026-11-01, and the packaged Direct app has run on QE65S90F since, exercising startup, catalog fetch and selector-driven views; cancellation is covered by the automated browser suite. See the [device validation record](../../reviews/2026-10-30-device-validation.md#outstanding-physical-checks--signed-off-2026-11-04); record runtime/build identity with the next release.
- [x] Run existing desktop checks and commit the compatibility record and bootstrap separately. Remove temporary probe UI. No signing/install occurs as a side effect of tests; use the explicit device-update workflow for the later physical acceptance session.

## Phase 1 — Guardrails and recovery

### Task 1: Establish an executable quality baseline

**Files:** `package.json`, `tsconfig.json`, new `eslint.config.mjs`, `.editorconfig`, `scripts/check-native.mjs`, `.github/workflows/quality.yml`; `tests/browser/viewing-flows.spec.ts`; existing Playwright configurations.

**Interfaces:** Produce `npm run check:types`, `check:format`, `lint`, `test:native`, and aggregate `npm run check`. `check` runs types, lint, format, unit/build, browser, Direct and native checks; browser suites run sequentially. Native script accepts `DOTNET_BIN`, falling back to the configured local SDK or `dotnet` on PATH; it never installs on a TV.

- [x] Record the dirty-tree baseline, current commands and tool versions; confirm 25 unit, 89 browser, six Direct, 354 Direct-native and 29 legacy-native checks before changing behavior. Make a selective checkpoint with the user's existing work intact.
- [x] Add the commands and a small TypeScript/React Hooks lint configuration plus the compatible TanStack Query ESLint plugin. Enable unused-code checks that already pass. Resolve existing reports explicitly; do not blanket-disable rules. Fix the observed formatting issue in `viewing-flows.spec.ts`.
- [x] Run desktop CI without signing certificates: Node checks, browser suites and plain .NET test executables. Keep Tizen packaging/device acceptance as a separately documented SDK/manual job; hosted CI must not depend on this Mac's ignored `.local` directory.
- [x] Verify `npm run check` fails on an intentional temporary type/format defect and passes after restoring it. Confirm no command signs, installs or contacts a TV. Commit the tooling baseline separately.

### Task 2: Make fatal recovery independent of the failing application

**Files:** `src/main.tsx`, new `src/app/FatalRecovery.tsx`; new `tests/browser/recovery.spec.ts`. **Finding:** CQ-01.

**Interfaces:** `FatalRecovery({ reload }: { reload: () => void })`; owns its own focus ID `recovery-reload` and minimal Enter/TV-OK handler. It must not depend on App, library loading or catalog state.

- [x] Add `render failure remains recoverable with host-style remote events`: route the App module to a deliberately throwing test module (without adding production test flags), assert the fallback button is focused, dispatch synthetic keydown with `keyCode: 13`, and assert exactly one reload request. Include a failed storage/catalog boot and absence of normal App listeners.
- [x] Run the new test against current code and confirm the missing remote bridge is the failure.
- [x] Extract the fallback and give its listener/focus lifecycle independent ownership; remove the commented-out obsolete scaling function while touching `main.tsx`.
- [x] Run the recovery test plus `npm test` and `npm run build`; confirm mouse and ordinary keyboard activation still work. Commit recovery alone.

## Phase 2 — Own application state and I/O

### Task 3: Give playback one state machine and cancellation boundary

**Files:** `src/App.tsx`, `src/components/Player.tsx`, `src/components/WebPlayer.tsx`, `src/app/store.ts`; new `src/features/playback/{session,store,capabilities,usePlaybackController}.ts` and `SourceDialog.tsx`; `tests/browser/review-fixes.spec.ts`, `viewing-flows.spec.ts`, `cursor-player.spec.ts`. **Findings:** CQ-02, CQ-10.

**Interfaces:** `PlayableTarget` is a movie target or a TV target with a required `Episode`; `toPlayableTarget(media, episode?)` validates that distinction. A feature-owned TanStack Store holds `PlaybackState`, a discriminated union of `idle`, `preparing`, `setup`, `source-edit`, `native` and `web`; only native state carries a real `Source`. Controller commands include `requestPlay(target, provider)`, `openSource(target)`, `cancelPending()`, `exit()` and `startSource(source, restart)`. Components use narrow selectors; tests construct isolated store/controller instances. Provider capabilities are a static typed record, not a plugin framework.

- [x] Turn the source-read audit probe into a regression: delay a real IndexedDB source-read callback, press Back, release it, and assert Home remains with no dialog/video. Also test two titles completing out of order, tab navigation during preparation and cancellation during setup persistence.
- [x] Run the failing cases. Preserve the existing source-**write** cancellation regression; it covers a different boundary.
- [x] Extract the controller and TanStack Store with a monotonically increasing request generation, invalidated synchronously on navigation/cancel/replacement. Actions read current store state rather than captured render snapshots. Consolidate independent `embedded`/`playback`/setup/source state; remove Cinezo's empty fake source. Extract `SourceDialog` without changing focus IDs or user copy; keep form drafts local and repository data in Query.
- [x] Keep URL construction/provider validation and capability selection in the playback boundary. Define the cancellable native launch interface together with its revision/launch-ID transport in Task 8; do not add an unused interface here or claim that React unmounting alone cancels a queued host launch.
- [x] Run viewing, return, source, provider and hide/autoplay regressions plus build/unit checks. Commit this state boundary before reorganizing other views.

### Task 4: Make library mutations keyed and idempotent

**Files:** `src/App.tsx`, `src/components/ContinueWatching.tsx`, `src/data/queryClient.ts`; new `src/app/useLibrary.ts`; `tests/browser/continue-watching.spec.ts`, new `tests/browser/library-commands.spec.ts`. **Finding:** CQ-03.

**Interfaces:** `useLibrary` exposes Query-backed saved/progress snapshots and `toggleSaved(media)`, `markWatched(target)`, `removeProgress(key)`, `undoRemove()`; pending state is keyed by media/playback key. Local reads use `['library', 'saved']` and `['library', 'progress']`; mutations write the existing storage facade until Task 5 hardens it. These queries are not part of disposable catalog persistence.

- [x] Add a regression delaying actual transaction completion, submit Save twice, and assert one title in both React and IndexedDB. Cover failure/retry and rapid remove/Undo while another key is saving.
- [x] Confirm the duplicate-card case fails before changing the command owner.
- [x] Implement repository read queries and mutation commands, guard/serialize work per key, and publish a keyed cache update or invalidate the affected query only after transaction commit. Query mutation keys alone do not deduplicate writes. Remove the matching App arrays rather than mirroring them into TanStack Store; keep unrelated titles operable and preserve saved sources during progress removal.
- [x] Verify reload consistency and Continue Watching behavior with unit/browser checks. Commit without changing library presentation.

### Task 5: Decode external and persisted data before it enters application state

**Files:** `src/lib/{tmdb,storage}.ts`, `src/types.ts`; new `src/data/{schemas,decoders,repositories}.ts`; `tests/{catalog,storage}.test.ts`, `tests/browser/recovery.spec.ts`. **Finding:** CQ-05.

**Interfaces:** Zod schemas back `decodePreferences(value: unknown): Preferences`, `decodeMedia(value: unknown): Media | undefined`, `decodeProgress(value: unknown): Progress | undefined`, and endpoint-specific decoders for TMDB result pages/details/seasons. Infer wire types from schemas and keep explicit transforms into domain models. Source records also validate keys/URLs. `storage` remains a compatibility facade over validated repositories during migration.

- [x] Add cases for `token: null`, non-boolean preferences, one damaged saved/progress entry among valid records, invalid rating/runtime values, missing arrays and malformed cached JSON. Assert valid user records survive and no entire-database reset occurs.
- [x] Run the new cases and verify the current trust/cast boundary fails them.
- [x] Replace catalog `any` with `unknown` at transport boundaries and decode with Zod `safeParse`; normalize only valid values. Default invalid preference fields individually, reject/quarantine invalid records, and validate cache entries before use. Avoid whole-object fallback that discards valid fields. Announce success/cache only after decoding.
- [x] Preserve database/store names and existing version-1 records. If a migration is needed, provide an explicit backward-reading path and migration fixtures; do not require uninstalling.
- [x] Run data tests, boot/recovery, saved/progress/return browser tests and production build. Commit decoding independently of cache policy.

### Task 6: Replace manual catalog lifecycle code with TanStack Query

**Files:** `src/lib/tmdb.ts`, `src/lib/storage.ts`, `src/components/{Search,Details,Browse}.tsx`, `src/App.tsx`, `src/main.tsx`, `src/data/queryClient.ts`; new `src/data/{catalogTransport,catalogPersistence}.ts`, `src/features/catalog/{queries,useCatalogPages,useSeriesContinuation}.ts`; `tests/{catalog,storage}.test.ts`, `tests/browser/{connection-regressions,details-requests,browse,remember-place}.spec.ts`. **Finding:** CQ-06.

**Interfaces:** `catalogKeys` and query-options factories in `queries.ts` identify endpoint, media type/ID, filters/sort, language and an opaque connection ID; tokens never enter keys or persisted metadata. Rotate that ID and clear old catalog queries/persistence on credential changes. Existing `CatalogClient` methods gain `{ signal?: AbortSignal }`; they fetch/decode but do not own another cache or in-flight registry. `useQuery` owns home/search/details/seasons and `useInfiniteQuery` owns browse pages. `useSeriesContinuation` reuses the same season query options via the shared QueryClient.

- [x] Add delayed A/successful B/late A-failure coverage: current results and connection state remain successful after A is abandoned. Hold a selected-season request while continuation subscribes and assert one concurrent GET; detach one consumer and verify the other can still finish. Keep the stop-scanning-after-Back case and test cache isolation after credential changes.
- [x] Configure catalog query defaults explicitly: **30-minute `staleTime`, 60-minute `gcTime`, `retry: false`, `refetchOnWindowFocus: false`**. Thread the query function's signal to `fetch`; let Query manage shared request ownership. Remove manual loading/error/page arrays and stale effects as each view moves. Retain cached data on refresh failure, report failures only for the current operation, and preserve explicit Retry.
- [x] Preserve second-to-last-row prefetch using **`hasNextPage && !isFetching`** before `fetchNextPage()`, with Task 11 owning the pure row calculation. Test held selection/repeated focus events cause only one next-page request, final-page stop and retry of the failed page. Browse and Search queries retain data for the app session (`gcTime: Infinity`); restored Browse routes disable automatic mount refetch. Browse queries therefore retain loaded pages including after 61 minutes away; explicit route/tab resets remove discarded browse queries. Do not set `maxPages` in this migration. Measure this retained memory in Task 11 before choosing a different restoration policy.
- [x] Add a bounded IndexedDB persister behind `PersistQueryClientProvider` using the official persistence lifecycle. Dehydrate successful catalog queries only, validate restored payloads, and use an opaque connection/schema buster. Proposed defaults: **60-minute `maxAge`, 200 persisted queries and 5 MiB of serialized payload**, evicting least-recently-updated entries until both budgets fit. Drop an individually oversized entry from persistence without altering live results. Query memory GC does not enforce this storage budget; confirm the defaults against TV measurements.
- [x] Add hydration/expiry/eviction/quota tests preserving settings, sources, saved titles and progress. Remove or migrate old disposable cache entries without resetting version-1 durable records. On durable-write quota failure, prune only disposable metadata and retry once; surface a remaining failure. Hydrate before fetching so restoration does not create duplicate requests or erase loading/error behavior.
- [x] Run catalog, storage, connection and browsing/return tests plus the full check command. Verify result data exists only in Query; route memory retains query identity, filters, focus and scroll. Commit catalog integration and persistence separately; do not add a custom promise/subscriber registry.

## Phase 3 — Make native and phone operations testable

### Task 7: Extract native lifecycle orchestration and improve diagnostic ownership

**Files:** `native/CineSphere.Direct/Program.cs`, `CrashJournal.cs`, `RemoteServer.cs`, project files and native test projects; new `Host/{HostController,HostState,HostPorts,HostDiagnostics,NuiScheduler}.cs`; new `native/shared/{CursorPolicy,PressLatch}.cs`; native named-case test files. **Findings:** CQ-07, CQ-08, CQ-10.

**Interfaces:** `HostState` records mode (`App`, `ProviderLoading`, `ProviderActive`, `ProviderSuspended`), navigation generation and pending operations. `IWebSurface` owns load/evaluate/focus/cursor adapter calls; evaluation completion carries captured generation and operation ID. `IUiScheduler.Schedule(TimeSpan, Action): IDisposable` returns a cancellation handle. The controller publishes immutable host/health snapshots; no background thread receives a NUI view.

- [x] First characterize current adapter-call order: app→provider, deferred hardware-video enable/reload, provider→app, pause/resume, focus assignment, OK latch and cursor reset. Add fake-surface callbacks that can complete in arbitrary order; prove provider A cannot update B and old banner timers cannot hide a newer error.
- [x] Extract the controller and adapters **without changing** the 32 ms pump, one-WebView design, keypad flags, hardware-video order or key-repeat acceleration. Expand multi-action statements while extracting. Move truly shared policies out of the legacy app and stop compiling unused private-DALi touch code into Direct. The legacy companion and its Overscan-derived touch code were later removed by product decision; the shared policies remain.
- [x] Add generation checks and cancellation to evaluations/deferred actions. Budget a drain to at most **one provider launch and eight native commands per tick**, preserving command order; measure the budget on TV before adopting a different value. Do not add timer-driven cursor movement or retry the failed hover coalescer in this task.
- [x] Add typed provider-input/focus/evaluation stage records and mode/operation counts, excluding page content, URLs and secrets. Track the active journal write and await it only within the existing **250 ms** termination budget. Test shutdown during an in-progress write and unavailable diagnostics storage.
- [x] Verify plain .NET controller/policy tests, Direct builds and all browser checks. Perform a separate TV acceptance session for open/play/pause/Back, repeated provider transitions and held/tapped arrows before release. Commit extraction and each behavior change separately. TV acceptance signed off 2026-11-04 (see the [device validation record](../../reviews/2026-10-30-device-validation.md#outstanding-physical-checks--signed-off-2026-11-04)).

### Task 8: Define a reliable Direct session protocol and persistent phone controller

**Files:** `src/lib/{directRemote,cursorPlayer}.ts`, `src/components/PhoneRemote.tsx`, `src/components/WebPlayer.tsx`, `src/App.tsx`, Settings/Onboarding; new `src/platform/{directTransport,directProtocol,runtime}.ts`, `src/features/phone/{controller,PhoneRemoteProvider,PhoneConnectButton,PhonePairingDialog}`; native `RemoteServer.cs`, new `Remote/{RemoteSession,RemoteProtocol}.cs`; phone `remote.js`; Direct/native tests. **Findings:** CQ-02, CQ-04, CQ-08.

**Interfaces:** `directRequest<T>(path, body?, { signal?, timeoutMs? })`, default **5,000 ms**. Version-2 state includes `hostRevision`; accepted commands carry that revision, an ID and server acceptance time. Host transitions/suspension increment the revision; ordinary React route changes do not. `ProviderLaunchRequest` carries `launchId`, URL and expected host revision; cancellation names the same launch ID. `PhoneRemoteProvider` owns the controller once; button and dialog consume feature-scoped context rather than a DOM slot/portal.

- [x] Convert the two-Back audit probe into desired behavior: two queued Back commands execute two committed navigation transitions. Add Enter→Back batching, a hung request timing out and polling recovering, stop/restart during a request, and no duplicate command execution.
- [x] Add native tests for delayed app Enter across provider transition, delayed provider Back across return, abandoned provider launch and callback completion after a new launch. Reject a command with the wrong host revision, or accepted more than **two seconds** earlier, at enqueue/dequeue as applicable. Use the injected server clock, not the phone's clock. A cancelled launch ID must not be accepted later or replayed after a stall.
- [x] Extract transport/controller/presentation. Dispatch state-changing app keys through current domain actions in sequence with explicit React commit acknowledgement, not synchronous replay or arbitrary sleeps. Abort session-owned requests on suspension/disposal. Implement revision/cancel handling on both clients and server together; old protocol clients get a controlled reconnect response rather than executing stale commands. Keep command delivery out of Query retries/caching; this protocol owns its deadlines and ordering. Task 10 later moves navigation actions into Store without changing this ordering contract.
- [x] Separate session/routing state from HTTP/asset transport; observe the accept task, bound response writes to **five seconds**, and cancel active work on shutdown. Refresh the LAN address snapshot when pairing starts without changing the stable loopback origin. Test missing/changed LAN addresses and a client that stops reading.
- [x] Run native checks and all Direct/provider browser tests; verify first-run pairing, Settings pairing and controls after leaving Settings. Review the protocol and controller-presentation extraction as separate commits in this vertical slice.

### Task 9: Correct supported shadow-root hover propagation

**Files:** `native/CineSphere.Direct/res/provider-input.js`, `tests/browser/provider-input.spec.ts`. **Finding:** CQ-09.

**Interfaces:** The existing helper signature and explicit cross-origin refusal stay unchanged. Supported pointer/mouse move events must reach an enclosing open-shadow host exactly once.

- [x] Turn the audit fixture into a desired-behavior regression: hit-test a button inside an open shadow root, dispatch a move, and assert host pointer/mouse listeners each receive one event. Confirm it fails because movement events stop at the shadow boundary.
- [x] Set the intended composed-event options without changing pointer timing, position, click behavior or native scheduling.
- [x] Run `npx playwright test tests/browser/provider-input.spec.ts`, native checks and the Direct build. Commit this isolated fix separately from protocol or cursor work.

## Phase 4 — Organize views and keep long sessions responsive

### Task 10: Finish feature ownership, focus/navigation and styling boundaries

**Files:** `src/App.tsx`, `src/app/store.ts`, `src/lib/{remote,viewMemory}.ts`, existing components/styles; new `src/app/{navigation,useNavigation}.ts`, feature view files from the layout above, shared CSS; browser navigation/layout tests. **Findings:** CQ-10 and the Details restoration follow-up.

**Interfaces:** A TanStack navigation store owns history, route memory and a synchronous navigation generation used by the playback controller. `useNavigation` is its selector/action facade for `navigate`, `back`, `selectTab`; every action reads current state and invalidates pending playback synchronously. Focus restoration and directional movement use one shared eligibility/scope rule. `ViewMemory.details` stores selected season and relevant focus/scroll, separately from Direct's full-page player-return record. Route memory contains query keys and UI coordinates, not copied query data.

- [x] Characterize and retain Back/search/filter/loaded-page semantics, explicit tab reset, modal scope, disabled/hidden controls and header-scroll behavior. Add selecting a season, opening a recommendation, Back and web-player Back with no native progress; assert the selected season survives.
- [x] Extract Home and My List presentation, navigation/focus ownership and native video lifecycle/progress concerns. Move shared navigation state into its TanStack Store and remove duplicate App history/state. Prove changing playback state does not rerender an unrelated navigation-only subscriber. Move remaining views into their feature folders; App becomes composition using the owners created above. Keep small pure helpers rather than creating generic utility layers.
- [x] Split CSS into tokens/base/controls and feature styles with one deliberate import order. Consolidate duplicate selectors near their owner while preserving computed appearance; keep shared Lucide scaling rules in `controls.css` without changing icon dimensions. Keep Chromium 76-compatible aspect-ratio fallbacks and TV rem scaling.
- [x] Run navigation, restoration, modal and 1080p/4K layout suites plus the aggregate check. Commit view moves and CSS consolidation separately, preserving behavior at each checkpoint.

### Task 11: Bound long-session rendering using measured navigation costs

**Files:** catalog Browse/query files from Task 6 and feature layout from Task 10, its feature CSS and the shared focus helper; `tests/browser/{browse,remember-place,scroll-navigation}.spec.ts`; new `src/features/catalog/pagination.ts` and `tests/browser/catalog-limits.spec.ts`. **Finding:** CQ-06.

**Interfaces:** `shouldPrefetch(focusedIndex: number, loadedCount: number, columns: number): boolean`; row-window navigation maps stable media IDs to logical indices rather than DOM child positions. Query retains loaded-page data for Back restoration; windowing changes rendering, not query ownership. Do not introduce a second page cache or discard pages with `maxPages` without a separate restoration design.

- [x] Record DOM count and remote-key latency for 1, 10 and 50 loaded pages at 1080p/4K. Separate the DOM handler duration from native dispatch latency; document the target TV and build identity. Desktop result: 1000 cards at 50 pages, p95 3.4 ms (1080p) and 3.1 ms (4K); see [catalog limits](../../reviews/2026-11-04-catalog-limits.md).
- [x] Add tests for partial final rows, one next-page request in flight, final-page stop, retry on the same page and selection preservation. Extract prefetch policy from DOM indexing and confirm existing pagination tests still exercise it. Rule now lives in `src/features/catalog/pagination.ts` with unit coverage; existing browser cases cover the listed behaviors.
- [ ] Proposed guardrails are **50 ms p95 DOM navigation duration** on QE65S90F and **90 rendered cards**. If either is exceeded, add a row window preserving logical focus IDs, metadata and scroll restoration; non-focusable spacers must not enter spatial navigation. If both are met, retain the measured simpler implementation and record that decision rather than adding virtualization without benefit. Decision so far: keep the full render; the 90-card trigger is exceeded, but the TV measurement must confirm the cost before a focus/restoration-sensitive windowing change (see the [limits record](../../reviews/2026-11-04-catalog-limits.md)).
- [ ] Verify navigation across window edges and Back after opening a title outside the initial window. Run all browser/layout tests and a measured TV browsing session before accepting the optimization. Commit measurements/policy extraction and any justified rendering change separately.

## Phase 5 — Reproducible releases and current documentation

### Task 12: Make build identity and edition-specific deployment reproducible

**Files:** `package.json`, `scripts/{build-direct,build-tv}.sh`, `scripts/release.mjs` and `scripts/release.d.mts`, `native/CineSphere.Direct/RemoteServer.cs`, `native/direct-tests/Program.cs`, `tests/release.test.ts`, `docs/acceptance.md`, README, `docs/{direct-phone,improvement-roadmap}.md`, `refactor-plan.md`. **Findings:** CQ-08, CQ-10.

**Interfaces:** Explicit Direct build/package/sign/install/verify commands. Configuration includes `TIZEN_CLI`, `SDB_CLI`, `TV_TARGET`/serial and `SIGNING_PROFILE`; credentials remain in the existing certificate store. The WGT edition was removed on 2026-11-01, so Direct is the only edition. A build manifest records commit, dirty flag, **source-content digest**, web-bundle digest, phone-bundle digest and native assembly digest; git SHA alone is insufficient for this working tree. Expose only non-secret identity through diagnostics.

- [x] Add dry-run packaging checks using a fake CLI executable that records arguments. Assert paths containing spaces work, the requested edition/profile/target is used, unsigned/development packages are not mistaken for the selected signed artifact, and failed checks stop installation. Covered by `tests/release.test.ts`: 10 cases including spaced paths, dev/unsigned rejection before any CLI call, and signing-exit propagation.
- [x] Separate local build/package from signing and installation. Reuse the documented update sequence through portable arguments/environment settings; preserve known local defaults as explicit configuration, not embedded machine paths in package scripts. Never install as a side effect of `check` or generic packaging. `build:direct` stops at the unsigned dev package; `build:tv` adds explicit signed/install stages; `release.mjs` reads `TIZEN_CLI`/`SDB_CLI`; `check` never references either.
- [x] Generate the manifest from actual source/artifacts, package it, and verify the served bundle/manifest against the selected signed package after launch. Keep the last known working signed artifact and its identity until the new build is accepted; do not overwrite the only rollback copy before device validation. `release.mjs manifest` hashes source, both bundles and the native assembly; the manifest is packaged and served at `/tv/build`; signing copies the previous package and manifest to `artifacts/rollback/`; `build:tv` verifies the running build ID after launch.
- [x] Update README/current roadmap to the actual feature layout and command names. Mark older generic plans superseded while retaining historical device records. Add a concise acceptance checklist with a build ID, tested TV, observations and rollback artifact; green desktop tests are not a TV-acceptance claim. README build/update/checks sections and the roadmap now match; [acceptance.md](../../acceptance.md) is the physical-TV checklist.
- [ ] Run the complete quality command, native SDK builds and packaging smoke checks. Only after an authorized device update, verify startup and the affected physical behaviors, record acceptance and retain the preceding artifact. Commit release tooling/docs separately from product behavior. Desktop evidence so far: `npm run check:types`, `npm run lint`, `npm run check:format`, `npm test` (158 passed), both native executables (651 Direct checks), `npm run build`, `npm run build:phone`, and manifest generation. Packaging through a real Samsung SDK and TV acceptance still need an authorised device update.

## Verification commands

After Task 1, each task ends with `npm run check` (zero failures). Use focused loops first:

- Recovery/state/library: `npx playwright test tests/browser/recovery.spec.ts tests/browser/review-fixes.spec.ts tests/browser/viewing-flows.spec.ts tests/browser/library-commands.spec.ts` as those new files are introduced.
- Data: `npx vitest run tests/catalog.test.ts tests/storage.test.ts tests/connection.test.ts`, then the browsing/connection regressions named in the task.
- Native host/protocol: `.local/dotnet6/dotnet run --project native/direct-tests/Direct.Tests.csproj` and `.local/dotnet6/dotnet run --project native/tests/Cursor.Tests.csproj`; SDK compilation uses `npm run build:direct` on a configured SDK machine. These local builds do not authorize installation.
- Direct and provider behavior: run `npm run build`, then `npm run test:direct`, then `npx playwright test tests/browser/provider-input.spec.ts tests/browser/direct-cursor.spec.ts tests/browser/player-return.spec.ts` sequentially.
- Native/interaction changes require the separate TV checklist in the task, with build identity and rollback artifact. Desktop success alone cannot close that step.

## Completion and delivery

Recommended order is the compatibility proof in Task 0, Tasks 1–6, then 7–9, then 10–12. Task 2 can ship independently while device compatibility acceptance is pending. The first useful delivery is **guardrails, recoverable failures and race-free playback/library commands**; the second is **validated Query-backed data and testable native/Direct session ownership**. Feature moves and performance work follow those boundaries rather than hiding the same problems in more files.

The overall work is complete when all reproduced defects have permanent desired-behavior regressions, each stateful workflow has one owner, default quality checks run reproducibly, and native behavior changes have their own physical-TV acceptance evidence. Keep the native freeze investigation open until evidence establishes its mechanism; organization improvements alone are not a resolution.
