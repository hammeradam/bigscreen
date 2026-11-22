# Saved OpenSubtitles Tracks for Continue Watching — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remember the OpenSubtitles file chosen for one movie or episode and re-download and reactivate it when that playback is resumed from Continue Watching.

**Architecture:** Persist only `{ fileId, language, label }` in IndexedDB under the playback key. On player mount, when the title's subtitle preference is enabled, re-run the existing native `search` then `download`, stage the WebVTT, and activate it with the saved label. Any explicit subtitle choice clears the record. No native service change.

**Tech Stack:** React + TypeScript, Zod, IndexedDB (`src/data/repositories.ts`), Vitest, Playwright.

**Spec:** [2026-11-15-opensubtitles-continue-design.md](../specs/2026-11-15-opensubtitles-continue-design.md)

**Status:** implemented 2026-11-15; see the [implementation record](../../reviews/2026-11-15-opensubtitles-continue.md).

## Global Constraints

- Metadata only. No subtitle text, credentials or provider documents stored.
- Key is `playbackKey(media, episode)`: `movie:<id>` or `tv:<id>:<season>:<episode>`. No cross-episode carryover.
- The native host requires a `search` before `download`; reuse both operations, do not change `OpenSubtitlesService`.
- Save/clear must never throw into playback; a restore failure is a non-blocking `report(...)` message.
- Existing uncommitted workspace changes are unrelated and must be preserved. Do not commit or stage anything.
- `react-hooks/exhaustive-deps` is an error; use `useLatest` for effect callbacks.

## Review Focus

- A saved record whose file dropped out of the top-40 search window: clear the record once and say it is no longer available, never loop.
- A slow restore racing a manual choice or the menu opening: cancel it, keep the user's choice, never activate the old track.
- Off chosen previously: a record must not resurrect subtitles when the title preference is disabled.
- Series: a record for S1E1 must not search when S1E2 opens.
- Storage read/write failure or a damaged record: playback continues, no unhandled rejection, no subtitle claim changes.

---

### Task 1: Saved-track record and storage

**Files:**
- Create: `src/lib/savedSubtitle.ts`
- Modify: `src/data/repositories.ts` (add three methods beside `setSubtitlePreference`)
- Test: `tests/saved-subtitle.test.ts`, `tests/storage.test.ts`

**Interfaces:**
- Produces:
  - `savedSubtitleKeySchema: z.ZodString` — accepts `movie:<id>` and `tv:<id>:<season>:<episode>` with positive integers.
  - `savedSubtitleSchema: z.ZodObject` with `version: 1`, `provider: "opensubtitles"`, `fileId: number` (positive int), `language: string` (`/^[a-z]{2,3}(-[a-z]{2})?$/`), `label: string` (trimmed, 1–256), `savedAt: number` (non-negative int).
  - `type SavedSubtitle = z.infer<typeof savedSubtitleSchema>`
  - `savedSubtitleStorageKey(key: string): string` → `saved-subtitle:<validated key>`
  - `storage.savedSubtitle(key: string): Promise<SavedSubtitle | undefined>`
  - `storage.setSavedSubtitle(key: string, value: SavedSubtitle): Promise<void>`
  - `storage.clearSavedSubtitle(key: string): Promise<void>`

- [x] **Step 1: Write the failing schema test**

`tests/saved-subtitle.test.ts`:

```ts
import { expect, it } from "vitest";
import {
  savedSubtitleKeySchema,
  savedSubtitleSchema,
} from "../src/lib/savedSubtitle";
const valid = {
  version: 1,
  provider: "opensubtitles",
  fileId: 42,
  language: "pt-br",
  label: "OpenSubtitles · pt-br · Dune WEB",
  savedAt: 1_700_000_000_000,
};
it("accepts a movie or episode key and a saved track record", () => {
  expect(savedSubtitleKeySchema.parse("movie:693134")).toBe("movie:693134");
  expect(savedSubtitleKeySchema.parse("tv:693134:1:2")).toBe("tv:693134:1:2");
  expect(savedSubtitleSchema.parse(valid)).toEqual(valid);
});
it("rejects invalid keys, providers, file ids, languages and labels", () => {
  for (const key of ["movie:0", "tv:1:0:1", "tv:1:1", "show:1", "movie:1:1:1"])
    expect(savedSubtitleKeySchema.safeParse(key).success).toBe(false);
  for (const patch of [
    { provider: "vidsrc" },
    { version: 2 },
    { fileId: 0 },
    { fileId: 1.5 },
    { language: "english" },
    { label: " " },
    { label: "x".repeat(257) },
    { savedAt: -1 },
  ])
    expect(savedSubtitleSchema.safeParse({ ...valid, ...patch }).success).toBe(
      false,
    );
});
```

- [x] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/saved-subtitle.test.ts`
Expected: FAIL, cannot resolve `../src/lib/savedSubtitle`.

- [x] **Step 3: Implement `src/lib/savedSubtitle.ts`**

Use Zod exactly as pinned in Interfaces. Export the key helper that validates the playback key before building the storage key.

- [x] **Step 4: Run the schema test to verify it passes**

Run: `npx vitest run tests/saved-subtitle.test.ts`
Expected: PASS, 2 tests.

- [x] **Step 5: Write the failing storage round-trip test**

Extend `tests/storage.test.ts` with:

```ts
it("stores and clears one saved OpenSubtitles track per playback key", async () => {
  const record = {
    version: 1 as const,
    provider: "opensubtitles" as const,
    fileId: 42,
    language: "en",
    label: "OpenSubtitles · en · Dune WEB",
    savedAt: 1,
  };
  await storage.setSavedSubtitle("movie:693134", record);
  await storage.setSavedSubtitle("tv:693134:1:2", {
    ...record,
    fileId: 43,
  });
  expect(await storage.savedSubtitle("movie:693134")).toEqual(record);
  expect((await storage.savedSubtitle("tv:693134:1:2"))?.fileId).toBe(43);
  expect(await storage.savedSubtitle("movie:1")).toBeUndefined();
  await storage.clearSavedSubtitle("movie:693134");
  expect(await storage.savedSubtitle("movie:693134")).toBeUndefined();
  expect((await storage.savedSubtitle("tv:693134:1:2"))?.fileId).toBe(43);
  await rawWrite("settings", "saved-subtitle:movie:2", {
    ...record,
    fileId: "42",
  });
  expect(await storage.savedSubtitle("movie:2")).toBeUndefined();
});
```

- [x] **Step 6: Run it to verify it fails**

Run: `npx vitest run tests/storage.test.ts`
Expected: FAIL, `storage.setSavedSubtitle is not a function`.

- [x] **Step 7: Add the three repository methods**

In `src/data/repositories.ts`, import the schema/type/helper and add beside `subtitlePreference`:

```ts
savedSubtitle: async (key: string) => {
  const parsed = savedSubtitleSchema.safeParse(
    await read<unknown>("settings", savedSubtitleStorageKey(key)),
  );
  return parsed.success ? parsed.data : undefined;
},
setSavedSubtitle: (key: string, value: SavedSubtitle) =>
  write("settings", savedSubtitleStorageKey(key), savedSubtitleSchema.parse(value)),
clearSavedSubtitle: (key: string) =>
  write("settings", savedSubtitleStorageKey(key), null, true),
```

- [x] **Step 8: Run both tests to verify they pass**

Run: `npx vitest run tests/saved-subtitle.test.ts tests/storage.test.ts`
Expected: PASS.

---

### Task 2: Save the chosen OpenSubtitles file and clear it on any other choice

**Files:**
- Modify: `src/lib/openSubtitles.ts` (add `SubtitleDownload`)
- Modify: `src/features/playback/OpenSubtitlesSearch.tsx` (`onLoad` payload)
- Modify: `src/features/playback/SubtitleMenu.tsx`, `src/features/playback/PlayerModals.tsx` (prop types)
- Modify: `src/features/playback/useTitleSubtitles.ts` (`episode`, record save, clear)
- Modify: `src/features/playback/Player.tsx` (pass `episode`, pass metadata, clear on choose)
- Test: `tests/browser/opensubtitles.spec.ts` (extend the first OpenSubtitles test)

**Interfaces:**
- Consumes: `storage.setSavedSubtitle`, `storage.clearSavedSubtitle`, `SavedSubtitle` from Task 1.
- Produces:
  - `interface SubtitleDownload { fileId: number; language: string; label: string; text: string }` in `src/lib/openSubtitles.ts`.
  - `onLoad(download: SubtitleDownload, signal: AbortSignal): Promise<void>` for `OpenSubtitlesSearch`, `SubtitleMenu` and `PlayerModals`.
  - `useTitleSubtitles(media: Media, episode: Episode | undefined, source: Source, defaultEnabled: boolean, report: (message: string) => void)`.
  - `load(label: string, text: string, saved?: { fileId: number; language: string }): void`.

- [x] **Step 1: Write the failing browser assertion**

In the existing `"OpenSubtitles works with no provider tracks and Off clears downloaded cues"` test, after the `video track` label assertion, add:

```ts
expect(
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/storage.ts");
    return storage.savedSubtitle("movie:693134");
  }),
).toMatchObject({
  version: 1,
  provider: "opensubtitles",
  fileId: 42,
  language: "en",
  label: "OpenSubtitles · en · Dune WEB",
});
```

Then, after the final Off click and empty-track assertion, add:

```ts
expect(
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/storage.ts");
    return storage.savedSubtitle("movie:693134");
  }),
).toBeUndefined();
```

- [x] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/browser/opensubtitles.spec.ts -g "no provider tracks"`
Expected: FAIL, `storage.savedSubtitle is not a function`.

- [x] **Step 3: Add the shared download type and thread it through**

`src/lib/openSubtitles.ts`:

```ts
export interface SubtitleDownload {
  fileId: number;
  language: string;
  label: string;
  text: string;
}
```

`OpenSubtitlesSearch.load` calls:

```ts
await onLoad(
  {
    fileId: result.fileId,
    language: result.language,
    label: `OpenSubtitles · ${result.language} · ${result.label}`,
    text: response.text,
  },
  signal,
);
```

Update the `onLoad` type in `OpenSubtitlesSearch`, `SubtitleMenu` and `PlayerModals` to `(download: SubtitleDownload, signal: AbortSignal) => Promise<void>`.

- [x] **Step 4: Save and clear in the subtitle hook**

In `useTitleSubtitles`:

- Import `playbackKey` and `storage` already imported.
- Add `episode` parameter after `media`; compute `const savedKey = playbackKey(media, episode);`.
- In `load(label, text, saved?)`, after `track.load(label, text)`, when `saved` is present:

```ts
void storage
  .setSavedSubtitle(savedKey, {
    version: 1,
    provider: "opensubtitles",
    fileId: saved.fileId,
    language: saved.language,
    label: label.slice(0, 256),
    savedAt: Date.now(),
  })
  .catch(() =>
    latestReport.current("Subtitle preference could not be saved on this device."),
  );
```

- In `choose(label)`, at the top after `manualRevision.current++`:

```ts
void storage.clearSavedSubtitle(savedKey).catch(() => {});
```

- In the restore effect, keep provider-label matching unchanged; add `savedKey` to the effect's dependencies only if the linter requires it (it reads no other value from it).

- [x] **Step 5: Wire Player**

- Call `useTitleSubtitles(media, episode, source, preferences.subtitles, report)`.
- Replace the `onLoadSubtitle` body parameter with `download: SubtitleDownload`; stage `download.text`, then call `capturedSubtitle.load(download.label, download.text, { fileId: download.fileId, language: download.language })`.
- In `chooseSubtitle`, before staging, call `void storage.clearSavedSubtitle(playbackKey(media, episode)).catch(() => {})` (import `storage` and `playbackKey`).

- [x] **Step 6: Run the browser test to verify it passes**

Run: `npx playwright test tests/browser/opensubtitles.spec.ts -g "no provider tracks"`
Expected: PASS.

- [x] **Step 7: Run the focused regressions**

Run: `npx playwright test tests/browser/subtitle-preferences.spec.ts tests/browser/stream-subtitles.spec.ts`
Expected: PASS.

---

### Task 3: Restore on the same playback

**Files:**
- Create: `src/features/playback/restoreSavedSubtitle.ts`
- Modify: `src/features/playback/Player.tsx` (restore effect and cancellation)
- Test: `tests/restore-saved-subtitle.test.ts`, `tests/browser/opensubtitles.spec.ts`

**Interfaces:**
- Consumes: `SavedSubtitle`, `storage.savedSubtitle`, `storage.subtitlePreference`, `storage.clearSavedSubtitle`, `openSubtitlesRequest`.
- Produces:
  - `type RestoreSavedSubtitleResult = { status: "restored"; label: string; text: string } | { status: "missing" }`
  - `restoreSavedSubtitle(saved: SavedSubtitle, media: Pick<Media, "type" | "id">, episode: Episode | undefined, signal: AbortSignal): Promise<RestoreSavedSubtitleResult>`

- [x] **Step 1: Write the failing helper test**

`tests/restore-saved-subtitle.test.ts`:

```ts
import { beforeEach, expect, it, vi } from "vitest";
import { openSubtitlesRequest } from "../src/lib/openSubtitles";
import { restoreSavedSubtitle } from "../src/features/playback/restoreSavedSubtitle";
vi.mock("../src/lib/openSubtitles", () => ({
  openSubtitlesRequest: vi.fn(),
}));
const request = vi.mocked(openSubtitlesRequest);
const saved = {
  version: 1 as const,
  provider: "opensubtitles" as const,
  fileId: 42,
  language: "pt-br",
  label: "OpenSubtitles · pt-br · Dune WEB",
  savedAt: 1,
};
beforeEach(() => request.mockReset());
it("searches in the saved language and downloads the saved file", async () => {
  request.mockResolvedValueOnce({
    results: [{ fileId: 7, language: "pt-br", label: "Other" }, { fileId: 42, language: "pt-br", label: "Dune WEB" }],
  });
  request.mockResolvedValueOnce({ text: "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\ncue\n\n" });
  const result = await restoreSavedSubtitle(saved, { type: "movie", id: 693134 }, undefined, new AbortController().signal);
  expect(request.mock.calls[0]).toEqual([
    "search",
    { type: "movie", id: 693134, season: undefined, episode: undefined, language: "pt-br" },
    expect.any(AbortSignal),
  ]);
  expect(request.mock.calls[1]).toEqual(["download", { fileId: 42 }, expect.any(AbortSignal)]);
  expect(result).toEqual({
    status: "restored",
    label: saved.label,
    text: "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\ncue\n\n",
  });
});
it("reports a missing file without downloading", async () => {
  request.mockResolvedValueOnce({ results: [{ fileId: 7, language: "pt-br", label: "Other" }] });
  const result = await restoreSavedSubtitle(saved, { type: "movie", id: 693134 }, undefined, new AbortController().signal);
  expect(result).toEqual({ status: "missing" });
  expect(request).toHaveBeenCalledTimes(1);
});
it("sends season and episode for a series", async () => {
  request.mockResolvedValueOnce({ results: [{ fileId: 42, language: "pt-br", label: "Dune WEB" }] });
  request.mockResolvedValueOnce({ text: "WEBVTT\n\n" });
  await restoreSavedSubtitle(saved, { type: "tv", id: 9 }, { id: 1, season: 2, number: 3, title: "", overview: "", still: null }, new AbortController().signal);
  expect(request.mock.calls[0][1]).toMatchObject({ type: "tv", id: 9, season: 2, episode: 3 });
});
```

- [x] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/restore-saved-subtitle.test.ts`
Expected: FAIL, cannot resolve `restoreSavedSubtitle`.

- [x] **Step 3: Implement `restoreSavedSubtitle`**

Search body: `{ type: media.type, id: media.id, season: episode?.season, episode: episode?.number, language: saved.language }`. Find `fileId === saved.fileId`; return `{ status: "missing" }` without downloading when absent. Otherwise download `{ fileId }` and return `{ status: "restored", label: saved.label, text }`.

- [x] **Step 4: Run the helper test to verify it passes**

Run: `npx vitest run tests/restore-saved-subtitle.test.ts`
Expected: PASS, 3 tests.

- [x] **Step 5: Write the failing restore browser tests**

Add to `tests/browser/opensubtitles.spec.ts`:

```ts
test("restores the saved OpenSubtitles track when the same playback opens", async ({ page }) => {
  let searches = 0;
  let downloads = 0;
  await page.route("**/tv/opensubtitles/search", (route) => {
    searches++;
    expect(route.request().postDataJSON()).toMatchObject({ type: "movie", id: 693134, language: "en" });
    return route.fulfill({ json: { results: [{ fileId: 42, language: "en", label: "Dune WEB" }] } });
  });
  await page.route("**/tv/opensubtitles/download", (route) => {
    downloads++;
    expect(route.request().postDataJSON()).toEqual({ fileId: 42 });
    return route.fulfill({ json: { text: "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nSaved cue\n\n" } });
  });
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/storage.ts");
    await storage.setSubtitlePreference("movie:693134", { version: 1, enabled: true, label: "OpenSubtitles · en · Dune WEB" });
    await storage.setSavedSubtitle("movie:693134", {
      version: 1, provider: "opensubtitles", fileId: 42, language: "en",
      label: "OpenSubtitles · en · Dune WEB", savedAt: 1,
    });
  });
  await open(page, { labels: [] });
  await expect(page.locator("video track")).toHaveAttribute("label", "OpenSubtitles · en · Dune WEB");
  expect(searches).toBe(1);
  expect(downloads).toBe(1);
});
```

Add three more cases:

- `"does not restore when subtitles were turned off"`: same seed with `enabled: false`, assert `video track` count 0 and `searches` 0 after the player control is enabled.
- `"does not carry a saved track into another episode"`: seed `tv:693134:1:1` and its preference (`tv:693134`), `open(page, { series: true, number: 2 })`, assert `searches` 0.
- `"opening the subtitle menu cancels a pending restore"`: make the search route await a promise; seed the record; `open(page)`; click the Subtitles button; release the search; assert no `video track` and that the record is still present.

- [x] **Step 6: Run them to verify they fail**

Run: `npx playwright test tests/browser/opensubtitles.spec.ts -g "restores the saved|turned off|another episode|cancels a pending"`
Expected: FAIL, no restored track (no restore code yet).

- [x] **Step 7: Implement the restore effect in Player**

Add refs/hooks at the top of `Player`:

```ts
const savedKey = playbackKey(media, episode);
const latestReport = useLatest(report);
const latestLoad = useLatest(capturedSubtitle.load);
const savedRestore = useRef<AbortController | null>(null);
```

After `capturedSubtitle` is created, add an effect with deps `[savedKey, preferences.subtitles, playback.video, latestReport, latestLoad]`:

```ts
useEffect(() => {
  const controller = new AbortController();
  savedRestore.current = controller;
  void (async () => {
    try {
      const [saved, preference] = await Promise.all([
        storage.savedSubtitle(savedKey),
        storage.subtitlePreference(mediaKey(media)),
      ]);
      if (controller.signal.aborted || !saved) return;
      if (!(preference?.enabled ?? preferences.subtitles)) return;
      const restored = await restoreSavedSubtitle(saved, media, episode, controller.signal);
      if (controller.signal.aborted) return;
      if (restored.status === "missing") {
        await storage.clearSavedSubtitle(savedKey).catch(() => {});
        latestReport.current(
          "Your saved OpenSubtitles subtitle is no longer available. Choose another in Subtitles.",
        );
        return;
      }
      const video = playback.video.current;
      if (!video) return;
      await stageSubtitleText(video, restored.text, controller.signal);
      if (controller.signal.aborted || !video.isConnected || playback.video.current !== video) return;
      latestLoad.current(restored.label, restored.text);
    } catch {
      if (!controller.signal.aborted)
        latestReport.current("Your saved OpenSubtitles subtitle could not be restored.");
    }
  })();
  return () => {
    controller.abort();
    if (savedRestore.current === controller) savedRestore.current = null;
  };
}, [savedKey, preferences.subtitles, playback.video, latestReport, latestLoad, media, episode]);
```

`media` and `episode` are objects; if they are unstable this effect reruns. Prefer keeping them out of the dependency list by capturing `mediaId`, `mediaType`, `season`, `number` primitives and passing a narrow object to `restoreSavedSubtitle`. Use `useLatest(media)`/`useLatest(episode)` only if the linter demands; primitives are better.

Cancel: in `chooseSubtitle`, first line `savedRestore.current?.abort();`; in `onOpenSubtitles`, `savedRestore.current?.abort();` before opening the menu. The cleanup aborts on unmount and key change.

- [x] **Step 8: Run the restore tests to verify they pass**

Run: `npx playwright test tests/browser/opensubtitles.spec.ts -g "restores the saved|turned off|another episode|cancels a pending"`
Expected: PASS.

- [x] **Step 9: Run the subtitle and Continue Watching regressions**

Run: `npx playwright test tests/browser/opensubtitles.spec.ts tests/browser/subtitle-preferences.spec.ts tests/browser/stream-subtitles.spec.ts tests/browser/continue-watching.spec.ts`
Expected: PASS.

---

### Task 4: Verification and records

**Files:**
- Create: `docs/reviews/2026-11-15-opensubtitles-continue.md`
- Modify: `docs/backlog.md`

- [x] **Step 1: Run the full static and unit checks**

Run: `npm run check:types && npm run lint && npm run check:format && npm test`
Expected: exit 0.

- [x] **Step 2: Run the affected browser suites and the production build**

Run: `npx playwright test tests/browser/opensubtitles.spec.ts tests/browser/subtitle-preferences.spec.ts tests/browser/stream-subtitles.spec.ts tests/browser/continue-watching.spec.ts`
Expected: exit 0.
Run: `npm run build`
Expected: exit 0.

- [x] **Step 3: Write the implementation record**

Record the design link, behavior, exact commands and results, the top-40 window limitation, the quota cost, and that no physical-TV or real OpenSubtitles check was performed.

- [x] **Step 4: Update the backlog**

Remove #28 from the table and renumber nothing (it is last). Add one acceptance item: “Validate saved OpenSubtitles restore on the TV”, with the implementation record link. Keep the table in the same format.
