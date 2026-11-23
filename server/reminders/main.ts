import { setTimeout as delay } from "node:timers/promises";
import { createServer } from "node:http";
import { ReminderRepository } from "./repository.ts";
import { handleReminderRequest } from "./api.ts";
import { runReminderCheck } from "./worker.ts";
import { fetchShowSchedule } from "../../src/features/shows/schedule.ts";
const repo = new ReminderRepository(
  process.env.REMINDER_DB ?? "reminders.sqlite",
);
if (process.argv.includes("--check")) {
  const token = process.env.TMDB_TOKEN;
  if (!token) throw Error("TMDB_TOKEN is required.");
  const result = await runReminderCheck(repo, (id, signal) =>
    fetchShowSchedule(
      id,
      async (path) => {
        for (let attempt = 0; attempt < 3; attempt++) {
          signal.throwIfAborted();
          const response = await fetch(`https://api.themoviedb.org/3${path}`, {
            headers: { Authorization: `Bearer ${token}` },
            signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
          });
          if (response.ok) return response.json();
          if (response.status !== 429 && response.status < 500)
            throw Error("TMDB request rejected");
          const retry = Number(response.headers.get("Retry-After"));
          await response.body?.cancel();
          await delay(
            Math.min(
              15000,
              Number.isFinite(retry) && retry > 0
                ? retry * 1000
                : 1000 * 2 ** attempt + Math.random() * 500,
            ),
            undefined,
            { signal },
          );
        }
        throw Error("TMDB request failed after retries");
      },
      signal,
    ),
  );
  console.log(JSON.stringify(result));
  repo.close();
  if (result.failed) process.exitCode = 1;
} else {
  // Bind loopback; terminate HTTPS and apply public rate limits at the reverse proxy.
  const buckets = new Map<string, { count: number; expires: number }>();
  const server = createServer(async (req, res) => {
    const address = req.socket.remoteAddress ?? "unknown";
    const now = Date.now();
    for (const [key, value] of buckets)
      if (value.expires < now) buckets.delete(key);
    const bucket = buckets.get(address) ?? { count: 0, expires: now + 60000 };
    bucket.count++;
    buckets.set(address, bucket);
    if (bucket.count > 120) {
      res.writeHead(429, { "Retry-After": "60" });
      res.end();
      return;
    }
    try {
      let size = 0;
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 32768) {
          res.writeHead(413);
          res.end();
          return;
        }
        chunks.push(chunk);
      }
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers))
        if (typeof value === "string") headers.set(key, value);
      const request = new Request(`http://localhost${req.url}`, {
        method: req.method,
        headers,
        ...(req.method === "GET" || req.method === "HEAD"
          ? {}
          : { body: Buffer.concat(chunks).toString() }),
      });
      const response = await handleReminderRequest(repo, request);
      res.writeHead(
        response.status,
        Object.fromEntries(response.headers.entries()),
      );
      res.end(await response.text());
    } catch {
      res.writeHead(500);
      res.end('{"error":"Request failed"}');
    }
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  server.listen(
    Number(process.env.PORT ?? 8787),
    process.env.HOST ?? "127.0.0.1",
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, () =>
      server.close(() => {
        repo.close();
        process.exit(0);
      }),
    );
}
