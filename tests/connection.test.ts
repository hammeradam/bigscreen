import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { validateToken } from "../src/lib/connection";
beforeEach(() => vi.stubGlobal("window", { setTimeout, clearTimeout }));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("validates an explicit trimmed bearer token without cached metadata", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValue(new Response(JSON.stringify({ success: true })));
  vi.stubGlobal("fetch", fetcher);
  await validateToken(" valid-token ");
  expect(fetcher).toHaveBeenCalledWith(
    "https://api.themoviedb.org/3/authentication",
    expect.objectContaining({
      cache: "no-store",
      headers: {
        Authorization: "Bearer valid-token",
        Accept: "application/json",
      },
    }),
  );
});
it("rejects empty values and v3 keys before a request", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  await expect(validateToken("  ")).rejects.toThrow("Enter");
  await expect(validateToken("a".repeat(32))).rejects.toThrow("v3 API key");
  expect(fetcher).not.toHaveBeenCalled();
});
it("rejects denied credentials and network failures", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response("{}", { status: 401 })),
  );
  await expect(validateToken("invalid")).rejects.toThrow("not accepted");
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(new TypeError("Failed to fetch")),
  );
  await expect(validateToken("offline")).rejects.toThrow("internet connection");
});

it.each(["not JSON", "null", "[]", "{}", '{"success":"true"}'])(
  "explains an unreadable authentication response (%s) as a service failure",
  async (body) => {
    vi.stubGlobal("fetch", async () => new Response(body));
    await expect(validateToken("valid-token")).rejects.toThrow(
      "verification response",
    );
  },
);
it("still distinguishes a readable unsuccessful verification from a malformed response", async () => {
  vi.stubGlobal(
    "fetch",
    async () => new Response(JSON.stringify({ success: false })),
  );
  await expect(validateToken("invalid-token")).rejects.toThrow(
    "Check the token",
  );
});
