import { describe, expect, it } from "vitest";
import { createCommandQueue } from "../src/phone/core/commands";
import type { DirectStatus } from "../src/platform/directProtocol";

const status = (mode: string) =>
  ({ mode, hostRevision: 7, protocolVersion: 5 }) as DirectStatus;

function fixture(fail?: {
  status: number;
  reconnect?: boolean;
  message: string;
}) {
  const sent: Array<Record<string, unknown>> = [];
  const pending: Array<() => void> = [];
  const errors: string[] = [];
  const busy: string[] = [];
  const disconnected: unknown[] = [];
  const timers = new Map<number, () => void>();
  let nextTimer = 1;
  let now = 0;
  const queue = createCommandQueue({
    send: (body) => {
      sent.push(body);
      return new Promise<void>((resolve, reject) => {
        pending.push(() => (fail ? reject(fail) : resolve()));
      });
    },
    onError: (message) => errors.push(message),
    onBusy: () => busy.push("busy"),
    onDisconnect: (failure) => disconnected.push(failure),
    now: () => now,
    schedule: (callback, ms) => {
      const id = nextTimer++;
      timers.set(id, () => {
        now += ms;
        callback();
      });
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
    for (const timer of entries) timer();
  };
  return {
    queue,
    sent,
    pending,
    errors,
    busy,
    disconnected,
    runTimers,
    settle,
  };
}

describe("command queue", () => {
  it("keeps one command in flight", async () => {
    const f = fixture();
    f.queue.setConnected(true);
    f.queue.update(status("app"));
    const first = f.queue.enqueue({ type: "play" });
    const second = f.queue.enqueue({ type: "pause" });
    expect(f.sent).toHaveLength(1);
    expect(f.sent[0]).toMatchObject({ type: "play", hostRevision: 7 });
    f.pending.shift()!();
    await f.settle();
    expect(f.sent).toHaveLength(2);
    expect(f.sent[1]).toMatchObject({ type: "pause", hostRevision: 7 });
    f.pending.shift()!();
    await expect(first).resolves.toBe(true);
    await expect(second).resolves.toBe(true);
  });

  it("rejects a command when eight more are already queued", async () => {
    const f = fixture();
    f.queue.setConnected(true);
    f.queue.update(status("app"));
    for (let index = 0; index < 9; index++)
      void f.queue.enqueue({ type: "key", key: "ArrowUp" });
    expect(f.busy).toHaveLength(0);
    await expect(
      f.queue.enqueue({ type: "key", key: "ArrowDown" }),
    ).resolves.toBe(false);
    expect(f.busy).toHaveLength(1);
    expect(f.sent).toHaveLength(1);
  });

  it("coalesces pointer movement into one throttled command", () => {
    const f = fixture();
    f.queue.setConnected(true);
    f.queue.update(status("provider"));
    f.queue.pointer(20, 0);
    f.queue.pointer(30, 5);
    expect(f.sent).toHaveLength(0);
    f.runTimers();
    expect(f.sent).toHaveLength(1);
    expect(f.sent[0]).toMatchObject({ type: "pointer", dx: 50, dy: 5 });
  });

  it("coalesces live typing for the same field into one pending insert", async () => {
    const f = fixture();
    f.queue.setConnected(true);
    f.queue.update(status("app"));
    const first = f.queue.enqueue({
      type: "insert",
      fieldId: "search",
      text: "d",
    });
    const second = f.queue.enqueue({
      type: "insert",
      fieldId: "search",
      text: "u",
    });
    const third = f.queue.enqueue({
      type: "insert",
      fieldId: "search",
      text: "ne",
    });
    expect(f.sent).toHaveLength(1);
    expect(f.sent[0]).toMatchObject({ type: "insert", text: "d" });
    f.pending.shift()!();
    await f.settle();
    expect(f.sent).toHaveLength(2);
    expect(f.sent[1]).toMatchObject({ type: "insert", text: "une" });
    f.pending.shift()!();
    await expect(first).resolves.toBe(true);
    await expect(second).resolves.toBe(true);
    await expect(third).resolves.toBe(true);
  });

  it("coalesces backspaces but never mixes fields", async () => {
    const f = fixture();
    f.queue.setConnected(true);
    f.queue.update(status("app"));
    void f.queue.enqueue({ type: "backspace", fieldId: "search", count: 1 });
    const first = f.queue.enqueue({
      type: "backspace",
      fieldId: "search",
      count: 1,
    });
    const second = f.queue.enqueue({
      type: "backspace",
      fieldId: "search",
      count: 2,
    });
    const other = f.queue.enqueue({
      type: "backspace",
      fieldId: "url",
      count: 1,
    });
    f.pending.shift()!();
    await f.settle();
    expect(f.sent[1]).toMatchObject({
      type: "backspace",
      fieldId: "search",
      count: 3,
    });
    f.pending.shift()!();
    await f.settle();
    expect(f.sent[2]).toMatchObject({
      type: "backspace",
      fieldId: "url",
      count: 1,
    });
    f.pending.shift()!();
    await expect(first).resolves.toBe(true);
    await expect(second).resolves.toBe(true);
    await expect(other).resolves.toBe(true);
  });

  it("clears the queue without replay on a host-revision conflict", async () => {
    const f = fixture({
      status: 409,
      reconnect: false,
      message: "screen changed",
    });
    f.queue.setConnected(true);
    f.queue.update(status("app"));
    void f.queue.enqueue({ type: "play" });
    void f.queue.enqueue({ type: "pause" });
    f.pending.shift()!();
    await f.settle();
    expect(f.errors).toEqual(["screen changed"]);
    expect(f.sent).toHaveLength(1);
    expect(f.disconnected).toHaveLength(0);
  });

  it("disconnects on a transport failure", async () => {
    const f = fixture({ status: 503, message: "offline" });
    f.queue.setConnected(true);
    f.queue.update(status("app"));
    void f.queue.enqueue({ type: "play" });
    f.pending.shift()!();
    await f.settle();
    expect(f.disconnected).toHaveLength(1);
    expect(f.errors).toHaveLength(0);
  });
});
