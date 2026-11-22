import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { catalogRequest } from "../src/data/catalogTransport";
import type { CatalogError } from "../src/lib/catalogRecovery";

const connection = { token: "test", language: "en-US", owner: {} };
let events: EventTarget;
let failures: CatalogError[];

beforeEach(() => {
  vi.useFakeTimers();
  events = new EventTarget();
  failures = [];
  events.addEventListener("catalog-failure", (event) => {
    failures.push((event as CustomEvent<{ error: CatalogError }>).detail.error);
  });
  vi.stubGlobal("window", Object.assign(events, { setTimeout, clearTimeout }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function stalledResponse() {
  vi.stubGlobal(
    "fetch",
    async (_url: string, options: RequestInit) =>
      new Response(
        new ReadableStream({
          start(body) {
            options.signal!.addEventListener(
              "abort",
              () => {
                body.error(
                  new DOMException("The request was aborted", "AbortError"),
                );
              },
              { once: true },
            );
          },
        }),
      ),
  );
}

it("preserves caller cancellation while reading a catalog response body", async () => {
  stalledResponse();
  const controller = new AbortController();
  const request = catalogRequest(
    connection,
    "/movie/1",
    (value) => value,
    {},
    controller.signal,
  );
  const outcome = request.catch((error: unknown) => error);
  await vi.advanceTimersByTimeAsync(1);
  controller.abort();
  expect(await outcome).toMatchObject({ name: "AbortError" });
  expect(failures).toEqual([]);
});

it("reports a deadline during body reading as a network failure", async () => {
  stalledResponse();
  const request = catalogRequest(connection, "/movie/1", (value) => value);
  const outcome = request.catch((error: unknown) => error);
  await vi.advanceTimersByTimeAsync(15000);
  expect(await outcome).toMatchObject({ kind: "network", path: "/movie/1" });
  expect(failures).toHaveLength(1);
  expect(failures[0].kind).toBe("network");
});

it("still reports invalid JSON as unreadable catalog data", async () => {
  vi.stubGlobal("fetch", async () => new Response("invalid JSON"));
  await expect(
    catalogRequest(connection, "/movie/1", (value) => value),
  ).rejects.toMatchObject({ kind: "service" });
  expect(failures).toHaveLength(1);
});
