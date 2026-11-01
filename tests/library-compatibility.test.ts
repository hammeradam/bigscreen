import { describe, expect, it } from "vitest";
import { createStore } from "@tanstack/react-store";
import { z } from "zod";
import { createAppQueryClient } from "../src/data/queryClient";

describe("library integration baseline", () => {
  it("isolates query caches between app lifecycles", async () => {
    const first = createAppQueryClient();
    const second = createAppQueryClient();
    try {
      await first.fetchQuery({
        queryKey: ["catalog", "probe"],
        queryFn: () => "ready",
      });
      expect(first.getQueryData(["catalog", "probe"])).toBe("ready");
      expect(second.getQueryData(["catalog", "probe"])).toBeUndefined();
    } finally {
      first.clear();
      second.clear();
    }
  });

  it("delivers cancellation to catalog work", async () => {
    const client = createAppQueryClient();
    let signal: AbortSignal | undefined;
    const pending = client.fetchQuery({
      queryKey: ["catalog", "pending"],
      queryFn: (context) => {
        signal = context.signal;
        return new Promise<string>((_resolve, reject) => {
          context.signal.addEventListener(
            "abort",
            () => reject(new Error("aborted")),
            { once: true },
          );
        });
      },
    });
    const result = pending.catch(() => undefined);
    await client.cancelQueries({ queryKey: ["catalog", "pending"] });
    await result;
    expect(signal?.aborted).toBe(true);
    expect(client.getQueryData(["catalog", "pending"])).toBeUndefined();
    client.clear();
  });

  it("characterizes the pinned Store and Zod APIs for the compatibility probe", () => {
    const schema = z.object({ count: z.number().int() });
    const store = createStore(schema.parse({ count: 0 }));
    store.setState((state) => ({ count: state.count + 1 }));
    expect(store.state.count).toBe(1);
    expect(schema.safeParse({ count: null }).success).toBe(false);
  });
});
