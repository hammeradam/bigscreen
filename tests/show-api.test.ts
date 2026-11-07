import { expect, it } from "vitest";
import { ReminderRepository } from "../server/reminders/repository";
import { handleReminderRequest } from "../server/reminders/api";
it("enrolls, authorizes, validates bodies and deletes household", async () => {
  const repo = new ReminderRepository(":memory:");
  try {
    const call = (
      path: string,
      method = "GET",
      body?: unknown,
      token?: string,
    ) =>
      handleReminderRequest(
        repo,
        new Request("https://example.test/v1" + path, {
          method,
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
      );
    const enrolled = await call("/households", "POST", { timezone: "UTC" });
    expect(enrolled.status).toBe(201);
    const { token } = await enrolled.json();
    expect((await call("/inbox")).status).toBe(401);
    expect(
      (
        await call(
          "/follows/10",
          "PUT",
          { following: true, remindersEnabled: true, clientRevision: 1 },
          token,
        )
      ).status,
    ).toBe(204);
    expect(
      (
        await call(
          "/follows/10",
          "PUT",
          {
            following: true,
            remindersEnabled: true,
            clientRevision: 1,
            unexpected: true,
          },
          token,
        )
      ).status,
    ).toBe(400);
    expect((await call("/inbox", "GET", undefined, token)).status).toBe(200);
    expect((await call("/household", "DELETE", undefined, token)).status).toBe(
      204,
    );
    expect((await call("/inbox", "GET", undefined, token)).status).toBe(401);
  } finally {
    repo.close();
  }
});
it("syncs versioned follow tombstones as a retryable batch", async () => {
  const repo = new ReminderRepository(":memory:");
  try {
    const token = repo.enroll("UTC");
    const request = () =>
      new Request("https://example.test/v1/sync", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          follows: [
            {
              seriesId: 10,
              following: true,
              remindersEnabled: true,
              clientRevision: 1,
            },
          ],
        }),
      });
    expect((await handleReminderRequest(repo, request())).status).toBe(200);
    expect((await handleReminderRequest(repo, request())).status).toBe(200);
  } finally {
    repo.close();
  }
});
