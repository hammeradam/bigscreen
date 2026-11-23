import { decodeDirectStatus } from "../../platform/directSchemas";
import type { DirectStatus } from "../../platform/directProtocol";
import { PhoneRequestError } from "./transport";
import type { RequestFailure } from "./commands";
import type { LinkState } from "./polling";

type Handlers = {
  onState: (status: DirectStatus) => void;
  onFailure: (failure: RequestFailure) => void;
  onLink: (state: LinkState) => void;
  onUnavailable: () => void;
};
type ParsedEvent = { name: string; data: string };

export function parseEvent(raw: string): ParsedEvent {
  let name = "message";
  let data = "";
  for (const line of raw.split("\n")) {
    const clean = line.endsWith("\r") ? line.slice(0, -1) : line;
    if (clean.startsWith("event:")) name = clean.slice(6).trim();
    else if (clean.startsWith("data:")) {
      const value = clean.slice(5);
      data +=
        (data ? "\n" : "") + (value.startsWith(" ") ? value.slice(1) : value);
    }
  }
  return { name, data };
}

// Reads `text/event-stream` frames. The host sends one compact JSON object per
// `state` event and a `ping` on idle, so a partial network chunk can split a
// frame; the buffer keeps the remainder until the blank-line terminator arrives.
export async function readEvents(
  response: Response,
  onEvent: (event: ParsedEvent) => void,
  signal?: AbortSignal,
) {
  if (!response.body)
    throw new PhoneRequestError("The stream closed.", 0, false);
  const reader = response.body.getReader();
  const cancel = () => {
    void reader.cancel().catch(() => {});
  };
  signal?.addEventListener("abort", cancel, { once: true });
  if (signal?.aborted) cancel();
  const encoder = new TextEncoder();
  const bounded = (text: string) => {
    if (encoder.encode(text).byteLength > 1024 * 1024)
      throw new PhoneRequestError(
        "The TV sent an oversized state frame.",
        0,
        false,
      );
  };
  const decoder = new TextDecoder();
  const frameEnd = /\r?\n\r?\n/;
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let delimiter = frameEnd.exec(buffer);
      while (delimiter) {
        const raw = buffer.slice(0, delimiter.index);
        buffer = buffer.slice(delimiter.index + delimiter[0].length);
        bounded(raw);
        onEvent(parseEvent(raw));
        delimiter = frameEnd.exec(buffer);
      }
      bounded(buffer);
    }
  } finally {
    signal?.removeEventListener("abort", cancel);
    cancel();
    reader.releaseLock();
  }
}

export function createStream(
  options: {
    open: (signal: AbortSignal) => Promise<Response | null>;
  } & Handlers & {
      isActive: () => boolean;
      isHidden: () => boolean;
      schedule?: (callback: () => void, ms: number) => number;
      clearTimer?: (id: number) => void;
    },
) {
  const schedule =
    options.schedule ??
    ((callback, ms) => setTimeout(callback, ms) as unknown as number);
  const clearTimer = options.clearTimer ?? ((id) => clearTimeout(id));
  let epoch = 0;
  let controller: AbortController | undefined;
  let retry: number | undefined;
  let attempts = 0;
  let reported = false;
  let unavailable = false;

  const clear = () => {
    if (retry !== undefined) {
      clearTimer(retry);
      retry = undefined;
    }
  };

  const fail = (failure: RequestFailure) => {
    if (!reported) {
      reported = true;
      options.onFailure(failure);
    }
  };

  const connect = async (current: number) => {
    if (current !== epoch || !options.isActive() || options.isHidden()) return;
    const active = new AbortController();
    controller = active;
    let opened = false;
    let expired = false;
    let watchdog: number | undefined;
    const watch = (ms: number) => {
      if (watchdog !== undefined) clearTimer(watchdog);
      watchdog = schedule(() => {
        expired = true;
        active.abort();
      }, ms);
    };
    watch(5000);
    try {
      const response = await options.open(active.signal);
      if (current !== epoch) return;
      if (!response) {
        unavailable = true;
        options.onUnavailable();
        return;
      }
      opened = true;
      watch(45000);
      attempts = 0;
      reported = false;
      options.onLink({ quality: "live" });
      await readEvents(
        response,
        ({ name, data }) => {
          if (current !== epoch) return;
          watch(45000);
          if (name === "state") {
            let state: DirectStatus;
            try {
              state = decodeDirectStatus(JSON.parse(data));
            } catch {
              fail(
                new PhoneRequestError(
                  "The TV returned incompatible connection data. Reload or update the app.",
                  0,
                  false,
                ),
              );
              return;
            }
            options.onState(state);
          } else if (name === "revoked") {
            throw new PhoneRequestError(
              "This phone session is out of date. Scan a new QR code on the TV.",
              401,
              false,
            );
          } else if (name === "sleeping") {
            throw new PhoneRequestError(
              "The TV app is paused. Open CineSphere on the TV.",
              503,
              false,
            );
          }
        },
        active.signal,
      );
      if (current !== epoch) return;
      fail(
        new PhoneRequestError(
          "The live connection closed. Reconnecting…",
          0,
          false,
        ),
      );
    } catch (error) {
      if (current !== epoch || (active.signal.aborted && !expired)) return;
      if (!opened) {
        // The host predates the stream (or is not the host at all). Polling is
        // the compatibility path and will report an auth failure if there is one.
        unavailable = true;
        options.onUnavailable();
        return;
      }
      if (error instanceof PhoneRequestError && error.status === 401) {
        options.onFailure(error);
        return;
      }
      fail(
        error instanceof PhoneRequestError
          ? error
          : new PhoneRequestError(
              "The live connection failed. Reconnecting…",
              0,
              false,
            ),
      );
    } finally {
      if (watchdog !== undefined) clearTimer(watchdog);
      active.abort();
      if (controller === active) controller = undefined;
    }
    if (current === epoch && !unavailable) {
      const delay = Math.min(1000 * 2 ** attempts, 10000);
      attempts++;
      retry = schedule(() => void connect(current), delay);
    }
  };

  return {
    start() {
      epoch++;
      clear();
      controller?.abort();
      unavailable = false;
      attempts = 0;
      reported = false;
      void connect(epoch);
    },
    stop() {
      epoch++;
      clear();
      controller?.abort();
      controller = undefined;
    },
  };
}
