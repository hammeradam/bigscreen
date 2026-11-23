import { describe, expect, it } from "vitest";
import { createStream, parseEvent, readEvents } from "../src/phone/core/stream";
import { PhoneRequestError } from "../src/phone/core/transport";
import type { LinkState } from "../src/phone/core/polling";
import type { DirectStatus } from "../src/platform/directProtocol";

const status = { mode: "app", hostRevision: 3 } as DirectStatus;

function channel() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start(value) {
      controller = value;
    },
  });
  const encoder = new TextEncoder();
  return {
    response: { body } as Response,
    push(chunk: string | Uint8Array) {
      controller.enqueue(
        typeof chunk === "string" ? encoder.encode(chunk) : chunk,
      );
    },
    close() {
      controller.close();
    },
  };
}

function fixture(open: (signal: AbortSignal) => Promise<Response | null>) {
  const states: DirectStatus[] = [];
  const links: LinkState[] = [];
  const failures: Array<{ status: number; message: string }> = [];
  const timers = new Map<number, { callback: () => void; ms: number }>();
  let next = 1;
  let unavailable = 0;
  const stream = createStream({
    open,
    onState: (value) => states.push(value),
    onFailure: (failure) => failures.push(failure),
    onLink: (link) => links.push(link),
    onUnavailable: () => unavailable++,
    isActive: () => true,
    isHidden: () => false,
    schedule: (callback, ms) => {
      const id = next++;
      timers.set(id, { callback, ms });
      return id;
    },
    clearTimer: (id) => {
      timers.delete(id);
    },
  });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const runTimers = () => {
    const entries = [...timers.values()];
    timers.clear();
    for (const timer of entries) timer.callback();
  };
  return {
    stream,
    states,
    links,
    failures,
    timers,
    settle,
    runTimers,
    unavailable: () => unavailable,
  };
}

describe("stream", () => {
  it("parses event fields and joins multi-line data", () => {
    expect(parseEvent('event: state\ndata: {"a":1}')).toEqual({
      name: "state",
      data: '{"a":1}',
    });
    expect(parseEvent("data: one\r\ndata: two\r")).toEqual({
      name: "message",
      data: "one\ntwo",
    });
  });

  it("assembles state frames split across chunks", async () => {
    let open!: (response: Response) => void;
    const f = fixture(
      () => new Promise((resolve) => (open = (response) => resolve(response))),
    );
    const stream = channel();
    f.stream.start();
    open(stream.response);
    await f.settle();
    expect(f.links).toEqual([{ quality: "live" }]);

    stream.push('event: state\ndata: {"mode":"app","host');
    await f.settle();
    expect(f.states).toHaveLength(0);
    stream.push('Revision":3}\n\n');
    await f.settle();
    expect(f.states).toEqual([status]);

    stream.push("event: ping\ndata: {}\n\n");
    await f.settle();
    expect(f.states).toHaveLength(1);
    f.stream.stop();
  });

  it("publishes CRLF state frames after a split delimiter arrives", async () => {
    const stream = channel();
    const f = fixture(async () => stream.response);
    const title = new TextEncoder().encode("🎬");
    f.stream.start();

    stream.push(
      'event: state\r\ndata: {"mode":"app","hostRevision":3,"title":"',
    );
    stream.push(title.subarray(0, 2));
    stream.push(title.subarray(2));
    stream.push('"}\r');
    await f.settle();
    expect(f.states).toEqual([]);

    stream.push("\n\r");
    await f.settle();
    expect(f.states).toEqual([]);

    stream.push("\n");
    await f.settle();
    expect(f.states).toEqual([{ ...status, title: "🎬" }]);
    f.stream.stop();
    stream.close();
  });

  it("reads both mixed LF and CRLF delimiters and drops an unfinished frame", async () => {
    const stream = channel();
    const events: Array<{ name: string; data: string }> = [];
    stream.push("event: notice\r\ndata: one\ndata: two\r\n\n");
    stream.push("data: next\n\r\ndata: unfinished\r\n");
    stream.close();

    await readEvents(stream.response, (event) => events.push(event));

    expect(events).toEqual([
      { name: "notice", data: "one\ntwo" },
      { name: "message", data: "next" },
    ]);
  });

  it("falls back to polling when the host has no event stream", async () => {
    const f = fixture(() => Promise.resolve(null));
    f.stream.start();
    await f.settle();
    expect(f.unavailable()).toBe(1);
    expect(f.failures).toEqual([]);
    expect(f.timers.size).toBe(0);
  });

  it("falls back when the first connection fails", async () => {
    const f = fixture(() =>
      Promise.reject(new PhoneRequestError("offline", 0, false)),
    );
    f.stream.start();
    await f.settle();
    expect(f.unavailable()).toBe(1);
    expect(f.failures).toEqual([]);
  });

  it("reports a dropped stream once and reconnects with backoff", async () => {
    const streams = [channel(), channel()];
    let opened = 0;
    const f = fixture(() => Promise.resolve(streams[opened++].response));
    f.stream.start();
    await f.settle();
    streams[0].push('event: state\ndata: {"mode":"app","hostRevision":1}\n\n');
    await f.settle();
    expect(f.states).toHaveLength(1);

    streams[0].close();
    await f.settle();
    expect(f.failures).toEqual([expect.objectContaining({ status: 0 })]);
    expect([...f.timers.values()][0].ms).toBe(1000);

    f.runTimers();
    await f.settle();
    streams[1].push('event: state\ndata: {"mode":"app","hostRevision":2}\n\n');
    await f.settle();
    expect(opened).toBe(2);
    expect(f.states).toHaveLength(2);
    expect(f.links[f.links.length - 1]).toEqual({ quality: "live" });
    expect(f.failures).toHaveLength(1);
    f.stream.stop();
  });

  it("stops without retrying", async () => {
    const streams = [channel(), channel()];
    let opened = 0;
    const f = fixture(() => Promise.resolve(streams[opened++].response));
    f.stream.start();
    await f.settle();
    streams[0].close();
    await f.settle();
    expect(f.timers.size).toBe(1);
    f.stream.stop();
    expect(f.timers.size).toBe(0);
  });
});

it.each([
  ["revoked", 401],
  ["sleeping", 503],
] as const)(
  "closes the live request after a %s event",
  async (event, expectedStatus) => {
    const body = channel();
    let signal: AbortSignal | undefined;
    const f = fixture(async (active) => {
      signal = active;
      return body.response;
    });
    f.stream.start();
    await f.settle();
    body.push(`event: ${event}\ndata: {}\n\n`);
    await f.settle();
    expect(f.failures).toEqual([
      expect.objectContaining({ status: expectedStatus }),
    ]);
    expect(signal?.aborted).toBe(true);
    expect(f.timers.size).toBe(event === "revoked" ? 0 : 1);
    f.stream.stop();
  },
);
