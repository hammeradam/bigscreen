# Phase 3 — TV catalog, onboarding and settings

Start from Phase 2's integrated primitives and Phase 1's route/focus baseline.
Own the TV shell, catalog, library, catalog onboarding and Settings. Phase 4
owns first-play provider setup and player source editing. Phase 5 owns the
TV pairing UI reached from the shell or Settings.

## 1. Shell, Home and browsing

- [ ] Trace the TV header, view memory and result focus in `src/App.tsx`,
  `src/app/useNavigation.ts`, `src/app/useRouteFocus.ts` and
  `src/styles/features-shell.css`. Separate current tab styling from focus.
  Preserve header entry, root Back and initial focus on an empty catalog.
- [ ] Rebuild Home's hierarchy in `src/features/home/HomePage.tsx` and the
  shell/catalog styles. Give featured content one lead action and Continue
  Watching high shelf priority. Design a reserved artwork fallback and clear
  cached, loading, empty and offline states.
- [ ] Update `Browse.tsx`, `Search.tsx` and their feature CSS. Keep active
  genre, sort and search query visible. Try the shared Sort popover, with
  genre choices in a panel if they need scrolling. Preserve result pagination,
  keyboard mode, Right from keyboard to results, the focused full title
  at larger text and Back to the same result and scroll.

## 2. Details and library

- [ ] Update `src/features/catalog/Details.tsx`, `features-details.css` and
  show tracking components. Prioritize Play/Resume and Browse episodes.
  Keep seasons next to Episodes and history/reminder actions quieter. Exercise
  aired, upcoming, watched, unknown duration, missing art, empty season, and
  retry states. One shared season failure yields one Retry episodes action.
- [ ] Update `src/features/library/` and the Following shelf. Use explicit
  add/remove copy and readable progress, preserve per-view filters and
  undo, and place focus on a surviving card/control if an item disappears.
  Secondary actions can use a compact menu after checking remote press counts.
- [ ] Preserve the December couch pass: one OK from the existing initial
  focus to Episode 1 in the one-season fixture, Down from the selected season
  and Up back from the episode row, restored Details episode/scroll after
  playback and the subsequent return to the originating Browse/Search view
  within the running app.

## 3. Setup, settings and recovery

- [ ] Update `src/features/onboarding/`, `src/features/settings/` and their
  styles. Group settings by intent. Show retained input, validation, busy and
  save feedback near its field or section. Keep rejected-credential and
  offline recovery usable by remote. Let Phase 5 own the connect-phone
  destination reached from the agreed Settings slot.
- [ ] Align `src/app/FatalRecovery.tsx`, `features-recovery.css` and the
  catalog recovery section of `src/App.tsx`. Show the nearest actionable
  retry and avoid duplicate banners for a local failure. Preserve cached
  browsing and permit retry without a focus jump.

## Checks and handoff

```sh
npm run check:types && npm run lint && npm run check:format
npm run test:browser -- tests/browser/couch-remote.spec.ts tests/browser/catalog-polish.spec.ts tests/browser/browse.spec.ts tests/browser/details-layout.spec.ts tests/browser/my-list-filters.spec.ts tests/browser/continue-watching.spec.ts tests/browser/show-tracking.spec.ts tests/browser/onboarding.spec.ts tests/browser/connection-regressions.spec.ts tests/browser/recovery.spec.ts tests/browser/remember-place.spec.ts
```

Phase exit requires comparable Home, Search and series Details captures,
plus settings/connection recovery at larger text. Report before/after
press counts and focus/scroll results. File any provider-return issue beyond
the running app under the existing backlog follow-up.
