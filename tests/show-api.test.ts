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
it.each([0, 1, 2])(
  "sync preserves stale item at position %i and applies unrelated follows",
  async (index) => {
    const repo = new ReminderRepository(":memory:");
    try {
      const token = repo.enroll("UTC");
      repo.follow(token, 10, false, false, 3);
      const follows = [11, 12].map((seriesId) => ({
        seriesId,
        following: true,
        remindersEnabled: true,
        clientRevision: 1,
      }));
      follows.splice(index, 0, {
        seriesId: 10,
        following: true,
        remindersEnabled: true,
        clientRevision: 1,
      });
      const request = () =>
        new Request("https://example.test/v1/sync", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: JSON.stringify({ follows }),
        });
      const response = await handleReminderRequest(repo, request());
      expect(response.status).toBe(200);
      expect((await response.json()).outcomes[index]).toMatchObject({
        seriesId: 10,
        status: "ignored",
        following: false,
        clientRevision: 3,
      });
      expect(repo.seriesIds()).toEqual([11, 12]);
      expect((await handleReminderRequest(repo, request())).status).toBe(200);
    } finally {
      repo.close();
    }
  },
);
it("sync reports equal conflicting revisions and rolls back storage failures", () => {
  const repo = new ReminderRepository(":memory:");
  try {
    const token = repo.enroll("UTC");
    repo.follow(token, 10, false, false, 3);
    const follow = {
      seriesId: 10,
      following: true,
      remindersEnabled: true,
      clientRevision: 3,
    };
    expect(repo.sync(token, [follow, follow])[0]).toMatchObject({
      status: "conflict",
      following: false,
      clientRevision: 3,
    });
    repo.db.exec(
      "CREATE TRIGGER fail_follow BEFORE INSERT ON subscriptions WHEN NEW.series=12 BEGIN SELECT RAISE(ABORT,'storage failure'); END;",
    );
    expect(() =>
      repo.sync(token, [
        { ...follow, seriesId: 11 },
        { ...follow, seriesId: 12 },
      ]),
    ).toThrow("storage failure");
    expect(repo.seriesIds()).toEqual([]);
  } finally {
    repo.close();
  }
});
