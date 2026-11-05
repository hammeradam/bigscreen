import type {
  DirectStatus,
  RemoteCommand,
} from "../../platform/directProtocol";
import {
  commandBackspaceLimit,
  commandTextLimit,
} from "../../platform/directProtocol";

export type OutgoingCommand = Omit<RemoteCommand, "id">;
export type RequestFailure = {
  status: number;
  reconnect?: boolean;
  message: string;
};
export type CommandQueue = {
  enqueue(command: OutgoingCommand): Promise<boolean>;
  pointer(dx: number, dy: number): void;
  clear(): void;
  update(status: DirectStatus | null): void;
  setConnected(value: boolean): void;
  flush(): void;
};
type Entry = {
  value: OutgoingCommand;
  resolve: (sent: boolean) => void;
  timer: number;
};

function mergeText(entry: Entry, value: OutgoingCommand): boolean {
  if (
    entry.value.type !== value.type ||
    entry.value.fieldId !== value.fieldId ||
    (value.type !== "insert" && value.type !== "backspace")
  )
    return false;
  if (value.type === "insert") {
    const current = entry.value.text ?? "";
    const extra = value.text ?? "";
    if (!current || !extra || current.length + extra.length > commandTextLimit)
      return false;
    entry.value = { ...entry.value, text: current + extra };
    return true;
  }
  const count = (entry.value.count ?? 1) + (value.count ?? 1);
  if (count > commandBackspaceLimit) return false;
  entry.value = { ...entry.value, count };
  return true;
}

const queuedTimeoutMs = 1500;

export function createCommandQueue(options: {
  send: (body: OutgoingCommand & { hostRevision: number }) => Promise<void>;
  onError: (message: string) => void;
  onBusy: () => void;
  onDisconnect: (failure: RequestFailure) => void;
  now?: () => number;
  schedule?: (callback: () => void, ms: number) => number;
  clearTimer?: (id: number) => void;
  max?: number;
  throttleMs?: number;
}): CommandQueue {
  const now = options.now ?? (() => performance.now());
  const schedule =
    options.schedule ??
    ((callback, ms) => setTimeout(callback, ms) as unknown as number);
  const clearTimer = options.clearTimer ?? ((id) => clearTimeout(id));
  const max = options.max ?? 8;
  const throttleMs = options.throttleMs ?? 65;
  const queue: Entry[] = [];
  let status: DirectStatus | null = null;
  let connected = false;
  let busy = false;
  let epoch = 0;
  let pendingDx = 0;
  let pendingDy = 0;
  let pointerAt = 0;
  let pointerTimer: number | undefined;

  const clear = () => {
    epoch++;
    if (pointerTimer !== undefined) {
      clearTimer(pointerTimer);
      pointerTimer = undefined;
    }
    pendingDx = pendingDy = 0;
    for (const entry of queue.splice(0)) {
      clearTimer(entry.timer);
      entry.resolve(false);
    }
  };

  const pump = () => {
    if (busy || !connected) return;
    if (pointerTimer !== undefined) {
      clearTimer(pointerTimer);
      pointerTimer = undefined;
    }
    let value: OutgoingCommand;
    let entry: Entry | undefined;
    const provider = status?.mode === "provider";
    if (provider && (Math.round(pendingDx) || Math.round(pendingDy))) {
      const wait = Math.max(0, throttleMs - (now() - pointerAt));
      if (wait) {
        pointerTimer = schedule(pump, wait);
        return;
      }
      const dx = Math.max(-200, Math.min(200, Math.round(pendingDx)));
      const dy = Math.max(-200, Math.min(200, Math.round(pendingDy)));
      pendingDx -= dx;
      pendingDy -= dy;
      pointerAt = now();
      value = { type: "pointer", dx, dy };
    } else {
      entry = queue.shift();
      if (!entry) return;
      clearTimer(entry.timer);
      value = entry.value;
    }
    const captured = epoch;
    busy = true;
    const body = { ...value, hostRevision: status?.hostRevision ?? 0 };
    options
      .send(body)
      .then(() => {
        entry?.resolve(captured === epoch && connected);
      })
      .catch((failure: RequestFailure) => {
        entry?.resolve(false);
        if (captured !== epoch) return;
        if (failure.status === 409 && !failure.reconnect) {
          // The host committed a different screen. Never replay the command.
          clear();
          options.onError(failure.message);
          return;
        }
        options.onDisconnect(failure);
      })
      .finally(() => {
        busy = false;
        pump();
      });
  };

  return {
    enqueue(value) {
      if (!connected) return Promise.resolve(false);
      const last = queue[queue.length - 1];
      if (last && mergeText(last, value))
        return new Promise<boolean>((resolve) => {
          const previous = last.resolve;
          last.resolve = (sent) => {
            previous(sent);
            resolve(sent);
          };
        });
      if (queue.length >= max) {
        options.onBusy();
        return Promise.resolve(false);
      }
      return new Promise<boolean>((resolve) => {
        const entry: Entry = { value, resolve, timer: 0 };
        entry.timer = schedule(() => {
          const index = queue.indexOf(entry);
          if (index < 0) return;
          queue.splice(index, 1);
          options.onError(
            "Control was not sent because the connection is busy. Try again.",
          );
          resolve(false);
        }, queuedTimeoutMs);
        queue.push(entry);
        pump();
      });
    },
    pointer(dx, dy) {
      pendingDx = Math.max(-2000, Math.min(2000, pendingDx + dx));
      pendingDy = Math.max(-2000, Math.min(2000, pendingDy + dy));
      pump();
    },
    clear,
    update(value) {
      status = value;
    },
    setConnected(value) {
      connected = value;
    },
    flush: pump,
  };
}
