import { z } from "zod";
import type { ReminderRepository } from "./repository.ts";
const positive = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const follow = z
  .object({
    following: z.boolean(),
    remindersEnabled: z.boolean(),
    clientRevision: positive,
  })
  .strict();
export async function handleReminderRequest(
  repo: ReminderRepository,
  request: Request,
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const json = (data: unknown, status = 200) =>
    Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
  try {
    if (request.method === "GET" && path === "/health")
      return json({ ok: true });
    const body = async () => {
      const text = await request.text();
      if (text.length > 32768) throw Error("Body too large");
      return JSON.parse(text);
    };
    if (request.method === "POST" && path === "/v1/households") {
      const { timezone } = z
        .object({ timezone: z.string().min(1).max(100) })
        .strict()
        .parse(await body());
      return json({ token: repo.enroll(timezone) }, 201);
    }
    const token = request.headers
      .get("Authorization")
      ?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    if (!token) return json({ error: "Unauthorized" }, 401);
    repo.authorize(token);
    if (path === "/v1/sync" && request.method === "POST") {
      const value = z
        .object({
          follows: z.array(follow.extend({ seriesId: positive })).max(500),
        })
        .strict()
        .parse(await body());
      for (const item of value.follows)
        repo.follow(
          token,
          item.seriesId,
          item.following,
          item.remindersEnabled,
          item.clientRevision,
        );
      return json({ items: repo.inbox(token) });
    }

    if (path === "/v1/inbox" && request.method === "GET")
      return json({ items: repo.inbox(token) });
    if (path === "/v1/inbox/ack" && request.method === "POST") {
      const { episodeIds } = z
        .object({ episodeIds: z.array(positive).max(500) })
        .strict()
        .parse(await body());
      repo.acknowledge(token, episodeIds);
      return new Response(null, { status: 204 });
    }
    const match = path.match(/^\/v1\/follows\/(\d+)$/);
    if (match && request.method === "PUT") {
      const value = follow.parse(await body());
      repo.follow(
        token,
        positive.parse(Number(match[1])),
        value.following,
        value.remindersEnabled,
        value.clientRevision,
      );
      return new Response(null, { status: 204 });
    }
    if (path === "/v1/household" && request.method === "DELETE") {
      repo.deleteHousehold(token);
      return new Response(null, { status: 204 });
    }
    return json({ error: "Not found" }, 404);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "Unauthorized") return json({ error: message }, 401);
    if (message === "Stale revision") return json({ error: message }, 409);
    return json({ error: "Invalid request" }, 400);
  }
}
