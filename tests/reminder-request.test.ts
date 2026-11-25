import { afterEach, expect, it, vi } from "vitest";
import { reminderRequest } from "../src/features/shows/reminderSync";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("loads reminder service data without the static AbortSignal timeout API", async () => {
  vi.stubGlobal("AbortSignal", {});
  await expect(
    reminderRequest(
      "status",
      undefined,
      async () => new Response(JSON.stringify({ configured: true })),
    ),
  ).resolves.toEqual({ configured: true });
});

it("keeps the reminder request deadline active while reading the body", async () => {
  vi.useFakeTimers();
  const fetcher: typeof fetch = async (_path, init) =>
    new Response(
      new ReadableStream({
        start(body) {
          init?.signal?.addEventListener(
            "abort",
            () => body.error(new DOMException("Aborted", "AbortError")),
            { once: true },
          );
        },
      }),
    );
  let error: unknown;
  void reminderRequest("status", undefined, fetcher).catch(
    (reason: unknown) => {
      error = reason;
    },
  );
  await vi.advanceTimersByTimeAsync(10000);
  expect(error).toMatchObject({ name: "AbortError" });
  expect(vi.getTimerCount()).toBe(0);
});

it.each([200, 503])(
  "clears the reminder deadline after status %s completes",
  async (status) => {
    vi.useFakeTimers();
    await reminderRequest(
      "status",
      undefined,
      async () => new Response("{}", { status }),
    ).catch(() => {});
    expect(vi.getTimerCount()).toBe(0);
  },
);
