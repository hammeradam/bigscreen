import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyRemoteCommand,
  createPhoneController,
  remoteState,
  type PhoneControllerPorts,
  type PhoneControllerState,
} from "../src/features/phone/controller";
import type {
  DirectCommands,
  DirectStatus,
  RemoteCommand,
} from "../src/platform/directProtocol";

const idle: DirectStatus = {
  protocolVersion: 5,
  hostRevision: 4,
  pairing: null,
  pending: null,
  paired: true,
  phoneName: "Test phone",
  mode: "app",
  title: "CineSphere",
};
function command(id: number): RemoteCommand {
  return { id, type: "key", key: "Escape" };
}
function setup(overrides: Partial<PhoneControllerPorts> = {}) {
  const state: { value: PhoneControllerState } = { value: {} };
  const ports: PhoneControllerPorts = {
    status: async () => idle,
    commands: async () => ({ commands: [], paired: true, hostRevision: 4 }),
    report: async () => undefined,
    dispatch: async () => undefined,
    visible: () => true,
    onChange: (next) => {
      state.value = next;
    },
    pollIntervalMs: 1000,
    ...overrides,
  };
  return { controller: createPhoneController(ports), state, ports };
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
describe("phone controller", () => {
  it("commits one batched command before dispatching the next", async () => {
    vi.useFakeTimers();
    let releaseFirst: (() => void) | undefined;
    const dispatched: number[] = [];
    let polls = 0;
    const { controller } = setup({
      commands: async () => {
        polls++;
        return {
          commands: polls === 1 ? [command(1), command(2)] : [],
          paired: true,
          hostRevision: 4,
        };
      },
      dispatch: async (item) => {
        dispatched.push(item.id);
        if (item.id === 1)
          await new Promise<void>((resolve) => {
            releaseFirst = resolve;
          });
      },
    });
    controller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(dispatched).toEqual([1]);
    releaseFirst?.();
    await vi.advanceTimersByTimeAsync(0);
    expect(dispatched).toEqual([1, 2]);
    controller.stop();
  });
  it("never replays an accepted command id after a restart", async () => {
    vi.useFakeTimers();
    const dispatched: number[] = [];
    const { controller } = setup({
      commands: async () => ({
        commands: [command(7)],
        paired: true,
        hostRevision: 4,
      }),
      dispatch: async (item) => {
        dispatched.push(item.id);
      },
    });
    controller.start();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(dispatched).toEqual([7]);
    controller.stop();
    controller.start();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(dispatched).toEqual([7]);
    controller.stop();
  });
  it("aborts an in-flight request on stop and polls again after restart", async () => {
    vi.useFakeTimers();
    let firstSignal: AbortSignal | undefined;
    let calls = 0;
    const { controller } = setup({
      status: (signal) => {
        calls++;
        if (calls === 1) {
          firstSignal = signal;
          return new Promise<DirectStatus>((_resolve, reject) =>
            signal.addEventListener("abort", () =>
              reject(
                Object.assign(new Error("Aborted"), { name: "AbortError" }),
              ),
            ),
          );
        }
        return Promise.resolve(idle);
      },
    });
    controller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toBe(1);
    controller.stop();
    expect(firstSignal?.aborted).toBe(true);
    controller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toBe(2);
    controller.stop();
  });
  it("aborts session-owned work and clears status on suspension", async () => {
    vi.useFakeTimers();
    let commandsSignal: AbortSignal | undefined;
    const { controller, state } = setup({
      commands: (signal) => {
        commandsSignal = signal;
        return new Promise<DirectCommands>((_resolve, reject) =>
          signal.addEventListener("abort", () =>
            reject(Object.assign(new Error("Aborted"), { name: "AbortError" })),
          ),
        );
      },
    });
    controller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(state.value.status).toEqual(idle);
    controller.suspend();
    expect(commandsSignal?.aborted).toBe(true);
    expect(state.value.status).toBeUndefined();
    controller.stop();
  });
  it("skips hidden commands but still advances their ids", async () => {
    vi.useFakeTimers();
    let visible = false;
    const dispatched: number[] = [];
    let polls = 0;
    const { controller } = setup({
      visible: () => visible,
      commands: async () => {
        polls++;
        return {
          commands:
            polls === 1 ? [command(1), command(2)] : [command(2), command(3)],
          paired: true,
          hostRevision: 4,
        };
      },
      dispatch: async (item) => {
        dispatched.push(item.id);
      },
    });
    controller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(dispatched).toEqual([]);
    visible = true;
    await vi.advanceTimersByTimeAsync(1000);
    expect(dispatched).toEqual([3]);
    controller.stop();
  });
  it("does not replay a command whose dispatch failed", async () => {
    vi.useFakeTimers();
    let attempts = 0;
    const { controller, state } = setup({
      commands: async () => ({
        commands: [command(9)],
        paired: true,
        hostRevision: 4,
      }),
      dispatch: async () => {
        attempts++;
        throw new Error("navigation refused");
      },
    });
    controller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(attempts).toBe(1);
    expect(state.value.error).toBe("navigation refused");
    await vi.advanceTimersByTimeAsync(1000);
    expect(attempts).toBe(1);
    controller.stop();
  });

  it("drops a batch when the host revision moved between status and commands", async () => {
    vi.useFakeTimers();
    const dispatched: number[] = [];
    let statusCalls = 0;
    const { controller } = setup({
      status: async () => ({
        ...idle,
        hostRevision: statusCalls++ === 0 ? 4 : 5,
      }),
      commands: async () => ({
        commands: [command(11)],
        paired: true,
        hostRevision: 5,
      }),
      dispatch: async (item) => {
        dispatched.push(item.id);
      },
    });
    controller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(dispatched).toEqual([]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(dispatched).toEqual([11]);
    controller.stop();
  });
});

describe("remote commands", () => {
  it("waits for an async cast before completing the command", async () => {
    let release: (() => void) | undefined;
    const cast = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    let settled = false;
    const applied = applyRemoteCommand(
      { id: 1, type: "cast", action: "open", titleType: "tv", titleId: 5 },
      cast,
    ).then(() => {
      settled = true;
    });
    await Promise.resolve();
    expect(cast).toHaveBeenCalledTimes(1);
    expect(settled).toBe(false);
    release?.();
    await applied;
    expect(settled).toBe(true);
  });

  it("prefers an open dialog title over the route heading", () => {
    const text = (value: string) => ({ textContent: value });
    vi.stubGlobal("document", {
      querySelector: (selector: string) => {
        if (selector === "[role=dialog] h2") return text("Set up playback");
        if (selector === "main h1, main h2") return text("Home");
        return null;
      },
      querySelectorAll: () => [],
    });
    expect(remoteState().title).toBe("Set up playback");
  });
});
