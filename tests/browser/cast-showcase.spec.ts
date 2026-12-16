import { expect } from "@playwright/test";
import { test } from "./fixtures";

for (const width of [1920, 900, 390]) {
  test(`cast portraits sit beside actor and character names at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1080 });
    await page.route("https://api.themoviedb.org/3/movie/693134?**", (route) =>
      route.fulfill({
        json: {
          id: 693134,
          title: "Dune: Part Two",
          credits: {
            cast: [
              {
                name: "Timothée Chalamet",
                character: "Paul Atreides",
                profile_path: "/cast-test.svg",
              },
              { name: "Zendaya", character: "Chani", profile_path: null },
              {
                name: "Rebecca Ferguson",
                character: "Lady Jessica",
                profile_path: "/broken-cast.jpg",
              },
              {
                name: "Actor with a very long name that needs to wrap",
                character: "Character with a very long name that needs to wrap",
              },
            ],
          },
        },
      }),
    );
    await page.route("**/w185/cast-test.svg", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="185" height="278"><rect width="185" height="278" fill="#536779"/></svg>',
      }),
    );
    await page.route("**/w185/broken-cast.jpg", (route) => route.abort());
    await page.goto("/");
    await page
      .getByRole("button", { name: "Details for Dune: Part Two", exact: true })
      .click();
    const section = page.getByRole("region", { name: "Cast", exact: true });
    await section.scrollIntoViewIfNeeded();
    const toggle = section.getByRole("button", { name: "Show all cast" });
    if (await toggle.count()) await toggle.click();
    const members = section.getByRole("listitem");
    await expect(members).toHaveCount(4);
    await expect(members.first()).toHaveText("Timothée ChalametPaul Atreides");
    await expect(members.nth(1)).toHaveText("ZendayaChani");
    const portrait = members.first().locator("img");
    await expect(portrait).toHaveAttribute(
      "src",
      "https://image.tmdb.org/t/p/w185/cast-test.svg",
    );
    await expect
      .poll(() =>
        portrait.evaluate((img: HTMLImageElement) => img.naturalWidth),
      )
      .toBeGreaterThan(0);
    await expect(members.nth(1).locator(".cast-portrait svg")).toHaveCount(1);
    await expect(members.nth(2).locator(".cast-portrait svg")).toHaveCount(1);
    for (const largeText of [false, true]) {
      await page
        .locator(".app")
        .evaluate(
          (app, on) => app.classList.toggle("large-text", on),
          largeText,
        );
      for (const member of await members.all()) {
        const photo = (await member.locator(".cast-portrait").boundingBox())!;
        const text = (await member.locator(".cast-info").boundingBox())!;
        expect(photo.width).toBeCloseTo(photo.height, 0);
        expect(text.x).toBeGreaterThan(photo.x + photo.width);
        expect(text.x + text.width).toBeLessThanOrEqual(width);
        expect(photo.x).toBeGreaterThanOrEqual(0);
        await expect(member.locator(".cast-portrait")).toHaveCSS(
          "border-radius",
          "50%",
        );
      }
    }
  });
}

for (const width of [1920, 900, 390]) {
  test(`cast preview fades the second row and expands from its centered button at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1080 });
    await page.route("https://api.themoviedb.org/3/movie/693134?**", (route) =>
      route.fulfill({
        json: {
          id: 693134,
          title: "Dune: Part Two",
          credits: {
            cast: Array.from({ length: 12 }, (_, i) => ({
              name: `Actor ${i}`,
              character: `Character ${i}`,
            })),
          },
        },
      }),
    );
    await page.goto("/");
    await page
      .getByRole("button", { name: "Details for Dune: Part Two", exact: true })
      .click();
    const section = page.getByRole("region", { name: "Cast", exact: true });
    const toggle = section.getByRole("button", {
      name: /Show all cast|Show less/,
    });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    for (const id of ["details-play", "details-save", "details-watched"]) {
      await page.locator(`[data-focus="${id}"]`).focus();
      await page.keyboard.press("ArrowDown");
      await expect(toggle).toBeFocused();
      await expect(toggle).toBeInViewport();
    }
    await expect(toggle).toHaveText("");
    await expect(toggle.locator("svg")).toHaveCount(1);
    await expect(toggle).toHaveCSS("border-radius", "50%");
    for (const largeText of [false, true]) {
      await page
        .locator(".app")
        .evaluate(
          (app, on) => app.classList.toggle("large-text", on),
          largeText,
        );
      await expect
        .poll(() => section.getByRole("listitem").count())
        .toBeLessThan(12);
      const preview = section.locator(".cast-preview");
      await expect(preview).toHaveCSS("overflow", "hidden");
      await expect(preview).toHaveCSS("mask-image", /linear-gradient/);
      const frame = (await preview.boundingBox())!;
      const hidden = section.locator('.cast-member[aria-hidden="true"]');
      const second = (await hidden.first().boundingBox())!;
      expect(second.y).toBeLessThan(frame.y + frame.height);
      expect(second.y + second.height).toBeGreaterThan(frame.y + frame.height);
      const button = (await toggle.boundingBox())!;
      expect(button.x + button.width / 2).toBeCloseTo(width / 2, 0);
      expect(button.width).toBeCloseTo(button.height, 0);
      await toggle.focus();
      await page.keyboard.press("Enter");
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await expect(toggle).toHaveAccessibleName("Show less");
      await expect(section.getByRole("listitem")).toHaveCount(12);
      await expect(preview).toHaveCSS("mask-image", "none");
      await expect(toggle).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(toggle).toHaveAccessibleName("Show all cast");
      await expect(toggle).toBeFocused();
    }
  });
}
