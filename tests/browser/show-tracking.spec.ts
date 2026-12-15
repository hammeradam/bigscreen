import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { asDirectHost } from "./direct";
test("show toggles retain focus while saving and after committing", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.locator('[data-focus^="home-tv:"]').first().click();
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    const original = storage.setShowFollow;
    storage.setShowFollow = async (...args: [number, boolean, boolean]) => {
      await new Promise<void>((resolve) =>
        window.addEventListener("release-follow-save", () => resolve(), {
          once: true,
        }),
      );
      return original(...args);
    };
  });
  const follow = page.locator('[data-focus="show-follow"]');
  const reminders = page.locator('[data-focus="show-reminders-toggle"]');
  await follow.click();
  await expect(follow).toBeFocused();
  await expect(follow).toHaveAttribute("aria-disabled", "true");
  await page.evaluate(() =>
    window.dispatchEvent(new Event("release-follow-save")),
  );
  await expect(follow).toHaveAccessibleName("Unfollow show");
  await expect(follow).toHaveAttribute("aria-disabled", "false");
  await expect(follow).toBeFocused();
  await reminders.click();
  await expect(reminders).toHaveAttribute("aria-disabled", "true");
  await expect(reminders).toBeFocused();
  await page.evaluate(() =>
    window.dispatchEvent(new Event("release-follow-save")),
  );
  await expect(reminders).toHaveAccessibleName("Reminders off");
  await expect(reminders).toHaveAttribute("aria-disabled", "false");
  await expect(reminders).toBeFocused();
  await follow.click();
  await expect(follow).toBeFocused();
  await expect(follow).toHaveAttribute("aria-disabled", "true");
  await page.evaluate(() =>
    window.dispatchEvent(new Event("release-follow-save")),
  );
  await expect(follow).toHaveAccessibleName("Follow show");
  await expect(follow).toHaveAttribute("aria-disabled", "false");
  await expect(follow).toBeFocused();
  await expect(reminders).toHaveCount(0);
});
test("show icon controls expose follow and reminder states without visible button text", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.locator('[data-focus^="home-tv:"]').first().click();
  const follow = page.locator('[data-focus="show-follow"]');
  await expect(follow).toHaveAccessibleName("Follow show");
  await expect(follow).toHaveAttribute("aria-pressed", "false");
  await expect(follow.locator("svg")).toHaveCount(1);
  await follow.click();
  await expect(follow).toHaveAccessibleName("Unfollow show");
  await expect(follow).toHaveAttribute("aria-pressed", "true");
  const reminders = page.locator('[data-focus="show-reminders-toggle"]');
  await expect(reminders).toHaveAccessibleName("Reminders on");
  await expect(reminders).toHaveAttribute("aria-pressed", "true");
  await expect(reminders.locator("svg")).toHaveCount(1);
  await reminders.click();
  await expect(reminders).toHaveAccessibleName("Reminders off");
  await expect(reminders).toHaveAttribute("aria-pressed", "false");
  await reminders.blur();
  await page.mouse.move(0, 0);
  await expect(reminders.locator(".show-control-tooltip")).toBeHidden();
  await reminders.focus();
  await expect(reminders.locator(".show-control-tooltip")).toHaveCount(0);
  await page.screenshot({ path: "artifacts/show-icon-controls.png" });
  await follow.click();
  await expect(follow).toHaveAccessibleName("Follow show");
  await expect(reminders).toHaveCount(0);
});
for (const scale of [1, 2]) {
  test(`followed show controls align in one row at ${scale}× with larger text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1920 * scale, height: 1080 * scale });
    await asDirectHost(page);
    await page.goto("/");
    await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
    await page.locator('[data-focus^="home-tv:"]').first().click();
    await page.evaluate(() =>
      document.querySelector(".app")!.classList.add("large-text"),
    );
    await page
      .getByRole("button", { name: "Follow show", exact: true })
      .click();
    const follow = page.getByRole("button", {
      name: "Unfollow show",
      exact: true,
    });
    const reminders = page.getByRole("button", {
      name: "Reminders on",
      exact: true,
    });
    await expect(reminders).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Episode reminder settings" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", {
        name: /Connect reminder service|Disconnect reminder service/,
      }),
    ).toHaveCount(0);
    const status = page
      .locator('[aria-live="polite"]')
      .filter({ hasText: /episode|watched|Caught up/i })
      .first();
    await expect(status).toBeVisible();
    const statusBox = (await status.boundingBox())!;
    const playBox = (await page
      .locator('[data-focus="details-play"]')
      .boundingBox())!;
    const followBox = (await follow.boundingBox())!;
    const remindersBox = (await reminders.boundingBox())!;
    expect(followBox.x).toBeGreaterThan(playBox.x + playBox.width);
    expect(followBox.y).toBeCloseTo(playBox.y, 0);
    expect(remindersBox.y).toBeCloseTo(playBox.y, 0);
    expect(followBox.height).toBeCloseTo(playBox.height, 0);
    expect(remindersBox.height).toBeCloseTo(playBox.height, 0);
    for (const button of [follow, reminders]) {
      const bounds = (await button.boundingBox())!;
      const icon = (await button.locator("svg").boundingBox())!;
      expect(icon.x + icon.width / 2).toBeCloseTo(
        bounds.x + bounds.width / 2,
        0,
      );
      expect(icon.y + icon.height / 2).toBeCloseTo(
        bounds.y + bounds.height / 2,
        0,
      );
    }
    expect(statusBox.y).toBeGreaterThanOrEqual(
      Math.max(
        (await follow.boundingBox())!.y + (await follow.boundingBox())!.height,
        (await reminders.boundingBox())!.y +
          (await reminders.boundingBox())!.height,
      ) + 12,
    );
    await page.screenshot({
      path: `artifacts/show-following-layout-${scale}x.png`,
    });
  });
}
test("follow is independent from My List and persists after reloading", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.locator('[data-focus^="home-tv:"]').first().click();
  await page.getByRole("button", { name: "Follow show", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Unfollow show", exact: true }),
  ).toBeVisible();
  const follows = await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    return storage.showFollows();
  });
  expect(follows.some((f: { following: boolean }) => f.following)).toBe(true);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Following", exact: true }),
  ).toBeVisible();
  await page.locator('[data-focus^="home-tv:"]').first().click();
  await expect(
    page.getByRole("button", { name: "Unfollow show", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Unfollow show", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Follow show", exact: true }),
  ).toBeVisible();
});

test("cached reminders can be dismissed offline and stay dismissed after restart", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.evaluate(async () => {
    const { storage } = await import("/src/lib/" + "storage.ts");
    await storage.setShowFollow(100088, true, true);
    await storage.setReminderInbox({
      items: [
        {
          seriesId: 100088,
          seriesTitle: "The Last of Us",
          episodeId: 99,
          season: 1,
          episode: 2,
          airDate: "2026-11-07",
        },
      ],
      updatedAt: 1,
    });
  });
  await page.reload();
  await expect(
    page.getByRole("heading", {
      name: "The Last of Us · 1 new episode",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Dismiss reminder", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "New episodes", exact: true }),
  ).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "New episodes", exact: true }),
  ).toHaveCount(0);
});
test("season watched action supports undo and excludes unaired episodes", async ({
  page,
}) => {
  await page.route("https://api.themoviedb.org/3/tv/*/season/*", (route) =>
    route.fulfill({
      json: {
        episodes: [1, 2].map((n) => ({
          id: n,
          episode_number: n,
          name: `Episode ${n}`,
          overview: "",
          still_path: null,
          air_date: n === 1 ? "2026-01-01" : "2099-01-01",
        })),
      },
    }),
  );
  await page.goto("/");
  await expect(page.locator('[data-focus="hero-details"]')).toBeFocused();
  await page.locator('[data-focus^="home-tv:"]').first().click();
  await page
    .getByRole("button", { name: "Season actions", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Mark aired episodes watched", exact: true })
    .click();
  await expect(page.locator(".episode-state")).toHaveText(["Watched"]);
  await page
    .getByRole("button", { name: "Undo season change", exact: true })
    .click();
  await expect(page.locator(".episode-state")).toHaveCount(0);
});
