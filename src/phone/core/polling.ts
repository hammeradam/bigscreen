import type { DirectStatus } from "../../platform/directProtocol";
import type { RequestFailure } from "./commands";

export type LinkState =
  | { quality: "live" }
  | { quality: "good" | "slow"; ms: number }
  | { quality: "lost" };

const connectedIntervalMs = 800;
const disconnectedIntervalMs = 2500;
const goodRoundTripMs = 400;

export function createPolling(options: {
  request: () => Promise<DirectStatus>;
  onState: (status: DirectStatus) => void;
  onFailure: (failure: RequestFailure) => void;
  onLink: (state: LinkState) => void;
  isConnected: () => boolean;
  isHidden: () => boolean;
  isActive?: () => boolean;
  now?: () => number;
  schedule?: (callback: () => void, ms: number) => number;
  clearTimer?: (id: number) => void;
}): { start(): void; stop(): void; refresh(): void } {
  const now = options.now ?? (() => performance.now());
  const schedule =
    options.schedule ??
    ((callback, ms) => setTimeout(callback, ms) as unknown as number);
  const clearTimer = options.clearTimer ?? ((id) => clearTimeout(id));
  const active = options.isActive ?? (() => true);
  let epoch = 0;
  let inFlight = false;
  let timer: number | undefined;

  const clear = () => {
    if (timer !== undefined) {
      clearTimer(timer);
      timer = undefined;
    }
  };

  const poll = (current: number) => {
    if (current !== epoch || inFlight || !active()) return;
    inFlight = true;
    const started = now();
    options
      .request()
      .then((status) => {
        if (current !== epoch) return;
        const elapsed = Math.round(now() - started);
        options.onLink({
          quality: elapsed < goodRoundTripMs ? "good" : "slow",
          ms: elapsed,
        });
        options.onState(status);
      })
      .catch((failure: RequestFailure) => {
        if (current !== epoch) return;
        options.onLink({ quality: "lost" });
        options.onFailure(failure);
      })
      .finally(() => {
        if (current !== epoch) return;
        inFlight = false;
        if (!active() || options.isHidden()) return;
        timer = schedule(
          () => poll(current),
          options.isConnected() ? connectedIntervalMs : disconnectedIntervalMs,
        );
      });
  };

  return {
    start() {
      epoch++;
      inFlight = false;
      clear();
      poll(epoch);
    },
    stop() {
      epoch++;
      clear();
    },
    refresh() {
      if (!epoch || !active() || options.isHidden()) return;
      clear();
      poll(epoch);
    },
  };
}
