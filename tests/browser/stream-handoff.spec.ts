import { expect } from "@playwright/test";
import { test } from "./fixtures";
import { asDirectHost } from "./direct";

for (const matching of [true, false]) {
  test(`stream return ${matching ? "opens native controls and can fall back" : "rejects a different launch"}`, async ({
    page,
  }) => {
    await asDirectHost(page);
    const launches: string[] = [];
    await page.route("**/tv/provider", (route) => {
      launches.push(route.request().postDataJSON().url);
      return route.fulfill({ json: { accepted: true } });
    });
    await page.route("**/tv/status", (route) =>
      route.fulfill({ json: { mode: "app", paired: false } }),
    );
    await page.route("**/tv/commands", (route) =>
      route.fulfill({ json: { commands: [], paired: false } }),
    );
    await page.route("https://cdn.example.com/**", (route) => route.abort());
    await page.addInitScript(
      ({ matching }) => {
        (
          window as unknown as {
            cinesphereDirect: { postMessage: (text: string) => void };
          }
        ).cinesphereDirect = {
          postMessage(text) {
            if (JSON.parse(text).kind !== "stream-claim") return;
            window.dispatchEvent(
              new CustomEvent("cinesphere-stream", {
                detail: {
                  launchId: matching ? "stream-1" : "wrong",
                  base: "https://vidsrc.buzz/_stream?id=1",
                  playlist:
                    "#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:10,\nhttps://cdn.example.com/1.ts\n#EXT-X-ENDLIST",
                },
              }),
            );
          },
        };
      },
      { matching },
    );
    await page.goto("/");
    await page.evaluate(() => {
      const media = {
        id: 693134,
        type: "movie",
        title: "Dune: Part Two",
        overview: "",
        year: "2024",
        genres: [],
        poster: null,
        backdrop: null,
      };
      sessionStorage.setItem(
        "cinesphere-stream-target",
        JSON.stringify({
          media,
          launchId: "stream-1",
          at: Date.now(),
          restart: false,
        }),
      );
      sessionStorage.setItem(
        "cinesphere-player-return",
        JSON.stringify({ media }),
      );
    });
    await page.goto("/?playerReturn=1&streamReturn=1");
    await expect(page).not.toHaveURL(/streamReturn/);
    if (!matching) {
      await expect(page.locator("video")).toHaveCount(0);
      await expect(
        page.getByText("Stream handoff expired. Open the title again."),
      ).toBeVisible();
      return;
    }
    await expect(page.locator(".player-page")).toBeVisible();
    await expect(page.locator("video")).toHaveAttribute("src", /^blob:/);
    await expect(page.locator("iframe")).toHaveCount(0);
    await expect(
      page.getByRole("dialog", { name: "Playback interrupted" }),
    ).toBeVisible();
    await page.locator('[data-focus="player-edit"]').click();
    await expect.poll(() => launches.length).toBe(1);
    expect(launches[0]).toContain("vidsrc.buzz/embed/movie/693134");
    expect(launches[0]).not.toContain("nativeStream");
    expect(
      await page.evaluate(() =>
        sessionStorage.getItem("cinesphere-stream-target"),
      ),
    ).toBeNull();
  });
}
