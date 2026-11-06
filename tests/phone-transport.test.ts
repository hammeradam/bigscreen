import { afterEach, describe, expect, it, vi } from "vitest";
import { request } from "../src/phone/core/transport";

const reply = (status: number, body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("phone transport errors", () => {
  it("shows the host message when the TV is at its phone limit", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        reply(409, {
          error: "phone-limit",
          message:
            "This TV remembers up to 8 phones. Forget one before pairing another.",
        }),
      ),
    );
    await expect(
      request("/api/pair", { code: "code", name: "Phone" }),
    ).rejects.toMatchObject({
      message:
        "This TV remembers up to 8 phones. Forget one before pairing another.",
      status: 409,
      reconnect: false,
    });
  });

  it("keeps the generic conflict message for other conflicts", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => reply(409, { error: "pending" })),
    );
    await expect(request("/api/pair", {})).rejects.toMatchObject({
      message: "The TV changed screens. Try again.",
      status: 409,
    });
  });

  it("still treats a removed pairing as revoked", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => reply(401, { error: "rejected" })),
    );
    await expect(
      request("/api/state", undefined, "token"),
    ).rejects.toMatchObject({
      message: "Pairing ended. Scan a new QR code on the TV.",
      status: 401,
    });
  });
});
