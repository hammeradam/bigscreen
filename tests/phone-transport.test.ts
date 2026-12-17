import { afterEach, describe, expect, it, vi } from "vitest";
import { openEventStream, request } from "../src/phone/core/transport";
import { phoneLog } from "../src/phone/core/diagnostics";

const reply = (status: number, body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  phoneLog.clear();
});

describe("phone transport errors", () => {
  it("shows the host message when the TV is at its phone limit", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        reply(409, {
          error: "phone-limit",
          message:
            "This TV remembers up to 8 phones. Forget one before pairing another.",
        }),
      ),
    );
    await expect(
      request("/api/pair", { code: "code", name: "Phone" }),
    ).rejects.toMatchObject({
      message:
        "This TV remembers up to 8 phones. Forget one before pairing another.",
      status: 409,
      reconnect: false,
    });
  });

  it("keeps the generic conflict message for other conflicts", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => reply(409, { error: "pending" })),
    );
    await expect(request("/api/pair", {})).rejects.toMatchObject({
      message: "The TV changed screens. Try again.",
      status: 409,
    });
  });

  it("still treats a removed pairing as revoked", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => reply(401, { error: "rejected" })),
    );
    await expect(
      request("/api/state", undefined, "token"),
    ).rejects.toMatchObject({
      message: "Pairing ended. Scan a new QR code on the TV.",
      status: 401,
    });
  });
});

describe("phone request lifecycle", () => {
  it.each([undefined, { type: "pause" }])(
    "sends authenticated requests without putting the bearer in the URL (%j)",
    async (body) => {
      const fetcher = vi.fn(() => reply(200, { ok: true }));
      vi.stubGlobal("fetch", fetcher);
      await expect(
        request("/api/command", body, "private-token"),
      ).resolves.toEqual({ ok: true });
      expect(fetcher).toHaveBeenCalledWith(
        "/api/command",
        expect.objectContaining({
          method: body === undefined ? "GET" : "POST",
          cache: "no-store",
          headers: {
            Authorization: "Bearer private-token",
            ...(body === undefined
              ? {}
              : { "Content-Type": "application/json" }),
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
      );
      expect(JSON.stringify(phoneLog.getSnapshot())).not.toContain(
        "private-token",
      );
    },
  );

  it("accepts an empty 204 response and removes the deadline and caller listener", async () => {
    vi.useFakeTimers();
    const caller = new AbortController();
    const remove = vi.spyOn(caller.signal, "removeEventListener");
    vi.stubGlobal("fetch", async () => new Response(null, { status: 204 }));
    await expect(
      request("/api/command", {}, "", caller.signal),
    ).resolves.toEqual({});
    expect(vi.getTimerCount()).toBe(0);
    expect(remove).toHaveBeenCalledWith("abort", expect.any(Function));
  });

  it.each(["headers", "body"] as const)(
    "bounds a stalled response at five seconds while waiting for %s",
    async (stage) => {
      vi.useFakeTimers();
      let signal!: AbortSignal;
      vi.stubGlobal("fetch", (_path: string, options: RequestInit) => {
        signal = options.signal!;
        if (stage === "headers")
          return new Promise((_resolve, reject) => {
            signal.addEventListener("abort", () => reject(signal.reason), {
              once: true,
            });
          });
        return Promise.resolve(
          new Response(
            new ReadableStream({
              start(body) {
                signal.addEventListener(
                  "abort",
                  () => body.error(signal.reason),
                  { once: true },
                );
              },
            }),
          ),
        );
      });
      const outcome = request("/api/state").catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(4999);
      expect(signal.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(signal.aborted).toBe(true);
      expect(await outcome).toMatchObject({ status: 0, reconnect: false });
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it.each(["before", "during"])(
    "preserves caller cancellation %s a request without logging a connection failure",
    async (when) => {
      vi.useFakeTimers();
      const caller = new AbortController();
      const remove = vi.spyOn(caller.signal, "removeEventListener");
      vi.stubGlobal(
        "fetch",
        (_path: string, options: RequestInit) =>
          new Promise((_resolve, reject) => {
            const signal = options.signal!;
            if (signal.aborted) reject(signal.reason);
            else
              signal.addEventListener("abort", () => reject(signal.reason), {
                once: true,
              });
          }),
      );
      if (when === "before") caller.abort();
      const outcome = request("/api/state", undefined, "", caller.signal).catch(
        (error: unknown) => error,
      );
      if (when === "during") caller.abort();
      expect(await outcome).toMatchObject({ name: "AbortError" });
      expect(phoneLog.getSnapshot()).toEqual([]);
      expect(vi.getTimerCount()).toBe(0);
      expect(remove).toHaveBeenCalledWith("abort", expect.any(Function));
    },
  );

  it("cleans up after malformed JSON without exposing the response body", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", async () => new Response("private server response"));
    await expect(request("/api/state")).rejects.toMatchObject({
      status: 0,
      reconnect: false,
    });
    expect(vi.getTimerCount()).toBe(0);
    expect(JSON.stringify(phoneLog.getSnapshot())).not.toContain(
      "private server response",
    );
  });
});

describe("event stream transport", () => {
  it("keeps a successful stream open and authenticates in headers", async () => {
    const cancel = vi.fn();
    const response = new Response(new ReadableStream({ cancel }), {
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
    });
    const fetcher = vi.fn(async () => response);
    vi.stubGlobal("fetch", fetcher);
    const signal = new AbortController().signal;
    expect(await openEventStream("private-token", signal)).toBe(response);
    expect(fetcher).toHaveBeenCalledWith("/api/events", {
      method: "GET",
      cache: "no-store",
      signal,
      headers: {
        Accept: "text/event-stream",
        Authorization: "Bearer private-token",
      },
    });
    expect(cancel).not.toHaveBeenCalled();
    await response.body?.cancel();
  });

  it("cancels a legacy host response before falling back to polling", async () => {
    const cancel = vi.fn();
    vi.stubGlobal(
      "fetch",
      async () =>
        new Response(new ReadableStream({ cancel }), {
          headers: { "Content-Type": "application/json" },
        }),
    );
    expect(await openEventStream("", new AbortController().signal)).toBeNull();
    expect(cancel).toHaveBeenCalledOnce();
  });

  it.each([
    [401, { error: "rejected" }, false, "Pairing ended"],
    [409, { reconnect: true }, true, "out of date"],
    [503, { error: "sleeping" }, false, "paused"],
  ] as const)(
    "distinguishes host status %i from an unsupported stream",
    async (status, body, reconnect, message) => {
      vi.stubGlobal("fetch", () => reply(status, body));
      await expect(
        openEventStream("token", new AbortController().signal),
      ).rejects.toMatchObject({
        status,
        reconnect,
        message: expect.stringContaining(message),
      });
    },
  );

  it("preserves stream cancellation instead of reporting a connection error", async () => {
    const failure = new DOMException("Cancelled", "AbortError");
    vi.stubGlobal("fetch", async () => {
      throw failure;
    });
    await expect(
      openEventStream("", new AbortController().signal),
    ).rejects.toBe(failure);
  });
});
