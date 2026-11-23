import { test, expect } from "@playwright/test";
import {
  decodeDirectStatus,
  decodeDirectCommands,
  pairingRequestSchema,
  pairingStatusSchema,
} from "../../src/platform/directSchemas";

test("decodes native serialized pairing, state and queued commands", async ({
  request,
}) => {
  const headers = { "X-CineSphere-TV": "1" };
  await request.post("/tv/disconnect", { headers, data: {} });
  try {
    const status = decodeDirectStatus(
      await (await request.post("/tv/pairing", { headers, data: {} })).json(),
    );
    const code = new URL(status.pairing!.url).hash.slice(6);
    const pairing = pairingRequestSchema.parse(
      await (
        await request.post("/api/pair", {
          data: { code, name: "Contract phone" },
        })
      ).json(),
    );
    decodeDirectStatus(
      await (
        await request.post("/tv/approve", {
          headers,
          data: { id: pairing.requestId },
        })
      ).json(),
    );
    const approved = pairingStatusSchema.parse(
      await (
        await request.get(`/api/pair/${pairing.requestId}`, {
          headers: { Authorization: `Bearer ${pairing.requestToken}` },
        })
      ).json(),
    );
    const phoneHeaders = { Authorization: `Bearer ${approved.token}` };
    const state = decodeDirectStatus(
      await (await request.get("/api/state", { headers: phoneHeaders })).json(),
    );
    const sent = await request.post("/api/command", {
      headers: phoneHeaders,
      data: {
        type: "key",
        key: "Enter",
        hostRevision: state.hostRevision,
        protocolVersion: 8,
      },
    });
    expect(sent.ok()).toBe(true);
    const commands = decodeDirectCommands(
      await (await request.get("/tv/commands", { headers })).json(),
    );
    expect(commands.commands).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "key", key: "Enter" }),
      ]),
    );
  } finally {
    await request.post("/tv/disconnect", { headers, data: {} });
  }
});
