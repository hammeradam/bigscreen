import { afterEach, expect, it, vi } from "vitest";
import {
  fetchEpisodeSegments,
  parseIntroSegments,
  parseCreditsSegments,
  introAt,
  introToSkip,
} from "../src/lib/introSegments";
const target = { tmdbId: 100088, season: 1, episode: 2, duration: 3000 };
const response = (intro: unknown = [{ start_ms: 30000, end_ms: 90000 }]) => ({
  type: "tv",
  season: 1,
  episode: 2,
  group_duration_ms: 3000000,
  intro,
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it("converts all valid ranges and treats a null start as zero", () => {
  expect(
    parseIntroSegments(
      response([
        { start_ms: 120000, end_ms: 180000 },
        { start_ms: null, end_ms: 60000 },
      ]),
      target,
    ),
  ).toEqual([
    { start: 0, end: 60 },
    { start: 120, end: 180 },
  ]);
  expect(introAt([{ start: 30, end: 90 }], 30)).toEqual({ start: 30, end: 90 });
  expect(introAt([{ start: 30, end: 90 }], 90)).toBeUndefined();
  expect(introAt([{ start: 30, end: 90 }], 29)).toBeUndefined();
});
it("ignores missing, malformed, unbounded and out-of-video ranges", () => {
  expect(
    parseIntroSegments({ type: "tv", season: 1, episode: 2 }, target),
  ).toEqual([]);
  for (const intro of [
    null,
    {},
    [{ start_ms: -1, end_ms: 50000 }],
    [{ start_ms: 60000, end_ms: 50000 }],
    [{ start_ms: 0, end_ms: null }],
    [{ start_ms: 0, end_ms: 3000001 }],
    [{ start_ms: "0", end_ms: 90000 }],
    [{ start_ms: 0, end_ms: Infinity }],
  ])
    expect(parseIntroSegments(response(intro), target)).toEqual([]);
});
it("rejects a different episode, non-TV response, release mismatch or unknown duration", () => {
  for (const body of [
    { ...response(), episode: 3 },
    { ...response(), season: 2 },
    { ...response(), type: "movie" },
    { ...response(), group_duration_ms: 3100000 },
    { kind: "versions", versions: [] },
    null,
  ])
    expect(parseIntroSegments(body, target)).toEqual([]);
  expect(parseIntroSegments(response(), { ...target, duration: NaN })).toEqual(
    [],
  );
});
it("looks up the exact episode and release without credentials", async () => {
  const fetcher = vi.fn(
    async () =>
      new Response(
        JSON.stringify({
          ...response(),
          credits: [{ start_ms: 2900000, end_ms: null }],
        }),
        { status: 200 },
      ),
  );
  vi.stubGlobal("fetch", fetcher);
  expect(await fetchEpisodeSegments(target)).toEqual({
    intro: [{ start: 30, end: 90 }],
    credits: [{ start: 2900, end: 3000 }],
  });
  const [url, options] = fetcher.mock.calls[0] as unknown as [
    string,
    RequestInit,
  ];
  const query = new URL(url);
  expect(query.origin).toBe("https://api.theintrodb.org");
  expect(query.pathname).toBe("/v4/media");
  expect(Object.fromEntries(query.searchParams)).toMatchObject({
    tmdb_id: "100088",
    season: "1",
    episode: "2",
    duration_ms: "3000000",
    mapping: "official",
    details: "true",
  });
  expect(options.credentials).toBe("omit");
});
it("silently ignores unavailable, invalid and cancelled lookup results", async () => {
  for (const result of [
    new Response("", { status: 429 }),
    new Response("not json"),
  ]) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => result),
    );
    expect(await fetchEpisodeSegments(target)).toEqual({
      intro: [],
      credits: [],
    });
  }
  const controller = new AbortController();
  controller.abort();
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  expect(await fetchEpisodeSegments(target, controller.signal)).toEqual({
    intro: [],
    credits: [],
  });
  expect(fetcher).not.toHaveBeenCalled();
});
it("aborts slow lookups after five seconds", async () => {
  vi.useFakeTimers();
  vi.stubGlobal(
    "fetch",
    vi.fn(
      (_url: string, options: RequestInit) =>
        new Promise((_resolve, reject) =>
          options.signal!.addEventListener("abort", () =>
            reject(new Error("aborted")),
          ),
        ),
    ),
  );
  const request = fetchEpisodeSegments(target);
  await vi.advanceTimersByTimeAsync(5000);
  expect(await request).toEqual({ intro: [], credits: [] });
});

it("validates credits independently and resolves null ends to the actual duration", () => {
  const body = {
    ...response(),
    credits: [
      { start_ms: 2900000, end_ms: null },
      { start_ms: 2800000, end_ms: 2850000 },
    ],
  };
  expect(parseCreditsSegments(body, target)).toEqual([
    { start: 2800, end: 2850 },
    { start: 2900, end: 3000 },
  ]);
  expect(parseCreditsSegments({ ...body, intro: "bad" }, target)).toEqual(
    parseCreditsSegments(body, target),
  );
  for (const credits of [
    undefined,
    null,
    {},
    [{ start_ms: null, end_ms: null }],
    [{ start_ms: -1, end_ms: null }],
    [{ start_ms: 3000000, end_ms: null }],
    [{ start_ms: 2900000, end_ms: 2800000 }],
    [{ start_ms: 2900000, end_ms: 3000001 }],
    [{ start_ms: "2900000", end_ms: null }],
  ]) {
    expect(parseCreditsSegments({ ...body, credits }, target)).toEqual([]);
    expect(parseIntroSegments({ ...body, credits }, target)).toEqual([
      { start: 30, end: 90 },
    ]);
  }
  for (const invalid of [
    { ...body, episode: 3 },
    { ...body, season: 2 },
    { ...body, type: "movie" },
    { ...body, group_duration_ms: 3100000 },
  ])
    expect(parseCreditsSegments(invalid, target)).toEqual([]);
  expect(parseCreditsSegments(body, { ...target, duration: NaN })).toEqual([]);
});

it("offers the next unfinished intro even before its start", () => {
  const ranges = [
    { start: 30, end: 90 },
    { start: 120, end: 180 },
  ];
  for (const time of [0, 29, 30, 89])
    expect(introToSkip(ranges, time)).toEqual(ranges[0]);
  for (const time of [90, 119, 120, 179])
    expect(introToSkip(ranges, time)).toEqual(ranges[1]);
  expect(introToSkip(ranges, 180)).toBeUndefined();
  expect(introToSkip([], 0)).toBeUndefined();
});
