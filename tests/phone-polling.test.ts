import { describe, expect, it } from "vitest";
import { createPolling, type LinkState } from "../src/phone/core/polling";
import type { RequestFailure } from "../src/phone/core/commands";
import type { DirectStatus } from "../src/platform/directProtocol";

const status = { mode: "app", hostRevision: 3 } as DirectStatus;

function fixture() {
  const calls: Array<{
    resolve: (value: DirectStatus) => void;
    reject: (failure: RequestFailure) => void;
  }> = [];
  const states: DirectStatus[] = [];
  const links: LinkState[] = [];
  const failures: RequestFailure[] = [];
  const timers = new Map<number, { callback: () => void; ms: number }>();
  let next = 1;
  let now = 0;
  let connected = true;
  let hidden = false;
  let active = true;
  const polling = createPolling({
    request: () =>
      new Promise((resolve, reject) => calls.push({ resolve, reject })),
    onState: (value) => states.push(value),
    onFailure: (failure) => failures.push(failure),
    onLink: (link) => links.push(link),
    isConnected: () => connected,
    isHidden: () => hidden,
    isActive: () => active,
    now: () => now,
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
    polling,
    calls,
    states,
    links,
    failures,
    timers,
    settle,
    runTimers,
    setConnected: (value: boolean) => (connected = value),
    setHidden: (value: boolean) => (hidden = value),
    setActive: (value: boolean) => (active = value),
    setNow: (value: number) => (now = value),
  };
}

describe("polling", () => {
  it("polls every 800 ms while connected and 2500 ms while disconnected", async () => {
    const f = fixture();
    f.polling.start();
    expect(f.calls).toHaveLength(1);
    f.calls[0].resolve(status);
    await f.settle();
    expect([...f.timers.values()][0].ms).toBe(800);

    f.setConnected(false);
    f.runTimers();
    expect(f.calls).toHaveLength(2);
    f.calls[1].resolve(status);
    await f.settle();
    expect([...f.timers.values()][0].ms).toBe(2500);
  });

  it("does not poll while hidden and polls immediately on return", async () => {
    const f = fixture();
    f.setHidden(true);
    f.polling.start();
    f.calls[0].resolve(status);
    await f.settle();
    expect(f.timers.size).toBe(0);

    f.setHidden(false);
    f.polling.refresh();
    expect(f.calls).toHaveLength(2);
  });

  it("classifies round trips under 400 ms as good and others as slow", async () => {
    const f = fixture();
    f.polling.start();
    f.setNow(390);
    f.calls[0].resolve(status);
    await f.settle();
    expect(f.links[0]).toEqual({ quality: "good", ms: 390 });

    f.runTimers();
    f.setNow(1000);
    f.calls[1].resolve(status);
    await f.settle();
    expect(f.links[1]).toEqual({ quality: "slow", ms: 610 });
  });

  it("ignores a state from a superseded generation", async () => {
    const f = fixture();
    f.polling.start();
    f.polling.start();
    expect(f.calls).toHaveLength(2);
    f.calls[1].resolve(status);
    await f.settle();
    f.calls[0].resolve(status);
    await f.settle();
    expect(f.states).toHaveLength(1);
  });

  it("reports lost once on failure", async () => {
    const f = fixture();
    f.polling.start();
    f.calls[0].reject({ status: 503, message: "offline" });
    await f.settle();
    expect(f.links).toEqual([{ quality: "lost" }]);
    expect(f.failures).toEqual([{ status: 503, message: "offline" }]);
  });

  it("stops polling once the session is no longer active", async () => {
    const f = fixture();
    f.polling.start();
    f.setActive(false);
    f.calls[0].reject({ status: 401, message: "Pairing ended." });
    await f.settle();
    expect(f.failures).toHaveLength(1);
    expect(f.timers.size).toBe(0);
    f.polling.refresh();
    expect(f.calls).toHaveLength(1);
  });
});
