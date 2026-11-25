import { afterEach, expect, it, vi } from "vitest";
import {
  createPhoneLog,
  normalizeDiagnostics,
  playerSummary,
} from "../src/phone/core/diagnostics";
import { request } from "../src/phone/core/transport";
import { phoneLog } from "../src/phone/core/diagnostics";

afterEach(() => vi.unstubAllGlobals());
it("bounds phone history and rejects private fields and arbitrary categories", () => {
  const log = createPhoneLog();
  for (let i = 0; i < 205; i++)
    log.record("request", "info", {
      operation: "play",
      status: 200,
      token: "secret",
      text: "typed",
    } as never);
  log.record("https://private.example" as never, "error");
  expect(log.getSnapshot()).toHaveLength(200);
  expect(log.getSnapshot()[0].detail).toBe("play · HTTP 200");
  expect(JSON.stringify(log.getSnapshot())).not.toMatch(/secret|typed|private/);
});
it("normalizes bounded TV histories and exports only controlled diagnostic values", () => {
  const entry = {
    at: "2026-11-14T12:00:00Z",
    stage: "Error",
    provider: "vidy",
    transport: "hls-fmp4",
    failure: "StartupTimeout",
    width: 3840,
    height: 1600,
    position: 25,
    duration: 100,
    attempt: 2,
    metricsAt: "2026-11-14T12:00:00Z",
    url: "secret",
  };
  const result = normalizeDiagnostics({
    current: {
      events: [{ at: entry.at, stage: "startup", text: "secret" }],
      playback: {
        latest: { ...entry, stage: "VideoDecoded", failure: null },
        history: Array(40).fill(entry),
      },
    },
    previous: { playback: { history: [entry] } },
    token: "secret",
  });
  expect(result.logs).toHaveLength(34);
  expect(result.logs.filter((x) => x.level === "error")).toHaveLength(33);
  expect(result.logs.some((x) => x.source === "Previous TV run")).toBe(true);
  expect(JSON.stringify(result)).not.toContain("secret");
  expect(playerSummary(result.latest, Date.parse(entry.at))).toMatchObject({
    resolution: "3840 × 1600",
    freshness: "Live",
  });
  expect(
    playerSummary(result.latest, Date.parse(entry.at) + 20000).freshness,
  ).toBe("Stale · 20s old");
  expect(
    playerSummary(
      { ...result.latest!, stage: "Released" },
      Date.parse(entry.at),
    ).resolution,
  ).toBe("Unavailable");
});
it("handles missing and malformed diagnostics without fabricated media metrics", () => {
  expect(normalizeDiagnostics(null).latest).toBeNull();
  const result = normalizeDiagnostics({
    current: {
      playback: {
        latest: {
          stage: "VideoDecoded",
          at: "invalid",
          width: -1,
          height: Infinity,
          provider: "secret",
        },
        history: {},
      },
      events: [null, { stage: "private text" }],
    },
  });
  expect(result.logs).toEqual([]);
  expect(playerSummary(result.latest).resolution).toBe("Unavailable");
});
it("logs command outcomes and request failures without payloads or host error messages", async () => {
  phoneLog.clear();
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "private text" }), {
          status: 409,
        }),
      ),
  );
  await request(
    "/api/command",
    { type: "insert", text: "secret" },
    "bearer-secret",
  );
  await expect(
    request("/api/command", { type: "play" }, "bearer-secret"),
  ).rejects.toThrow();
  expect(phoneLog.getSnapshot().map((x) => x.level)).toEqual(["info", "error"]);
  expect(JSON.stringify(phoneLog.getSnapshot())).not.toMatch(/private|secret/);
});

it("uses current TV mode to distinguish a closed provider from web fallback", () => {
  const latest = normalizeDiagnostics({
    current: {
      playback: {
        latest: {
          stage: "WebOpen",
          provider: "vidy",
          transport: "web",
          at: new Date().toISOString(),
        },
      },
    },
  }).latest;
  expect(
    playerSummary(latest, Date.now(), { mode: "app", hasPlayback: false })
      .active,
  ).toBe(false);
  expect(
    playerSummary(
      {
        ...latest!,
        stage: "CaptureRejected",
        transport: "hls-fmp4",
        width: 3840,
        height: 1600,
      },
      Date.now(),
      { mode: "provider", hasPlayback: true },
    ),
  ).toMatchObject({
    active: true,
    kind: "Provider web player",
    resolution: "Unavailable",
  });
});
