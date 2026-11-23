import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DirectRequestError,
  directRequest,
} from "../src/platform/directTransport";

const abortError = () =>
  Object.assign(new Error("Aborted"), { name: "AbortError" });
function hangingFetch() {
  return vi.fn(
    (_path: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(abortError()));
      }),
  );
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
describe("directRequest", () => {
  it("times out a hung request after five seconds by default", async () => {
    vi.useFakeTimers();
    const fetchMock = hangingFetch();
    vi.stubGlobal("fetch", fetchMock);
    let settled = false;
    const request = directRequest("/tv/status");
    const rejection = expect(request).rejects.toMatchObject({
      name: "DirectRequestError",
      message: "Direct connection timed out. Try again.",
    } satisfies Partial<DirectRequestError>);
    request.then(
      () => {
        settled = true;
      },
      () => {
        settled = true;
      },
    );
    await vi.advanceTimersByTimeAsync(4999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await rejection;
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
  });
  it("honors caller cancellation without reporting a timeout", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", hangingFetch());
    const controller = new AbortController();
    const request = directRequest("/tv/status", undefined, {
      signal: controller.signal,
    });
    controller.abort();
    await expect(request).rejects.toMatchObject({ name: "AbortError" });
    await vi.advanceTimersByTimeAsync(5000);
  });
  it("marks an old protocol session for a controlled reconnect", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        return new Response(JSON.stringify({ reconnect: true }), {
          status: 409,
          headers: { "Content-Type": "application/json" },
        });
      }),
    );
    await expect(directRequest("/tv/provider", {})).rejects.toMatchObject({
      name: "DirectRequestError",
      status: 409,
      reconnect: true,
    });
  });
  it("keeps the unavailable message for ordinary failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("nope", { status: 503 })),
    );
    await expect(directRequest("/tv/status")).rejects.toMatchObject({
      message: "Direct connection unavailable. Try again.",
      reconnect: false,
    });
  });
  it("shows the host message when the TV is at its phone limit", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              error: "phone-limit",
              message:
                "This TV remembers up to 8 phones. Forget one before pairing another.",
            }),
            { status: 409, headers: { "Content-Type": "application/json" } },
          ),
      ),
    );
    await expect(directRequest("/tv/pairing", {})).rejects.toMatchObject({
      message:
        "This TV remembers up to 8 phones. Forget one before pairing another.",
      status: 409,
      reconnect: false,
    });
  });
  it("uses a readable fallback for a phone limit without host text", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: "phone-limit" }), {
            status: 409,
            headers: { "Content-Type": "application/json" },
          }),
      ),
    );
    await expect(directRequest("/tv/pairing", {})).rejects.toMatchObject({
      message:
        "This TV remembers the maximum number of phones. Forget one first.",
      status: 409,
    });
  });
  it("keeps the changed-screen message for other conflicts", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: "sleeping" }), {
            status: 409,
            headers: { "Content-Type": "application/json" },
          }),
      ),
    );
    await expect(directRequest("/tv/pairing", {})).rejects.toMatchObject({
      message: "The TV changed screens. Try again.",
      status: 409,
    });
  });
});

function stalledBodyFetch(status = 200) {
  return async (_path: string, init?: RequestInit) =>
    new Response(
      new ReadableStream({
        start(body) {
          init?.signal?.addEventListener(
            "abort",
            () => body.error(abortError()),
            { once: true },
          );
        },
      }),
      { status },
    );
}

it("times out a Direct response whose headers arrive but body stalls", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", stalledBodyFetch());
  let outcome: unknown;
  void directRequest("/tv/status").catch((error: unknown) => {
    outcome = error;
  });
  await vi.advanceTimersByTimeAsync(5000);
  expect(outcome).toMatchObject({
    name: "DirectRequestError",
    message: "Direct connection timed out. Try again.",
  });
});

it.each([200, 503])(
  "cancels Direct body reading after status %s headers have arrived",
  async (status) => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", stalledBodyFetch(status));
    const controller = new AbortController();
    let outcome: unknown;
    void directRequest("/tv/status", undefined, {
      signal: controller.signal,
    }).catch((error: unknown) => {
      outcome = error;
    });
    await vi.advanceTimersByTimeAsync(1);
    controller.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(outcome).toMatchObject({ name: "AbortError" });
    expect(vi.getTimerCount()).toBe(0);
  },
);

it.each([200, 204])(
  "cleans up body deadlines after status %s success",
  async (status) => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      async () =>
        new Response(status === 204 ? null : '{"ok":true}', { status }),
    );
    expect(await directRequest("/tv/status")).toEqual(
      status === 204 ? undefined : { ok: true },
    );
    expect(vi.getTimerCount()).toBe(0);
  },
);
it("reports malformed successful JSON and releases its deadline", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", async () => new Response("not-json"));
  await expect(directRequest("/tv/status")).rejects.toBeInstanceOf(SyntaxError);
  expect(vi.getTimerCount()).toBe(0);
});
