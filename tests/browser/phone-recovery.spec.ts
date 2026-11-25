import { test, expect } from "@playwright/test";
test("phone render recovery reloads controls and retains pairing", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("cinesphere-session", "remembered"),
  );
  await page.goto("/tests/compatibility/phone-recovery/index.html");
  await expect(page.getByRole("alert")).toContainText("Reload");
  await page.getByRole("button", { name: "Reload remote" }).click();
  await expect(
    page.getByRole("button", { name: "Remote ready" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("cinesphere-session")),
  ).toBe("remembered");
});
