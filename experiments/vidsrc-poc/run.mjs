import { chromium } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { preparePlaylist } from "./stream.mjs";

const args = process.argv.slice(2);
const headless = args.includes("--headless");
const target =
  args.find((arg) => !arg.startsWith("--")) ||
  "https://vidsrc.buzz/embed/movie/693134";
const url = new URL(target);
if (
  url.origin !== "https://vidsrc.buzz" ||
  !/^\/embed\/(movie\/\d+|tv\/\d+\/\d+\/\d+)$/.test(url.pathname)
)
  throw new Error(
    "Supply a https://vidsrc.buzz/embed/movie/ID or /embed/tv/ID/SEASON/EPISODE URL",
  );
const browser = await chromium.launch({
  headless,
  ...(args.includes("--chrome") ? { channel: "chrome" } : {}),
});
try {
  let capture;
  const capturePath = args
    .find((arg) => arg.startsWith("--capture="))
    ?.slice(10);
  if (capturePath) {
    const data = JSON.parse(await readFile(capturePath, "utf8"));
    capture = {
      title: String(data.title || "Captured stream"),
      playlist: preparePlaylist(data.playlist, data.base),
    };
  } else {
    const context = await browser.newContext();
    const provider = await context.newPage();
    const candidates = new Set();
    provider.on("request", (request) => {
      const u = new URL(request.url());
      if (u.origin === url.origin && u.pathname === "/_stream")
        candidates.add(u.href);
    });
    context.on("page", (page) => {
      if (page !== provider) void page.close();
    });
    console.log(
      "Opening provider. In headed mode, press Play if requested. Capture timeout: 90 seconds.",
    );
    const response = await provider.goto(url.href, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    if (response && !response.ok())
      throw new Error(
        `Provider returned HTTP ${response.status()}. Try headed mode or --chrome; no stream was captured.`,
      );
    const deadline = Date.now() + 90000;
    while (!capture && Date.now() < deadline) {
      for (const candidate of candidates) {
        candidates.delete(candidate);
        const result = await provider.evaluate(async (address) => {
          try {
            const response = await fetch(address, {
              signal: AbortSignal.timeout(10000),
            });
            if (!response.ok) return null;
            const text = await response.text();
            if (text.length > 2_000_000 || !text.includes("#EXTINF:"))
              return null;
            return { text, base: response.url };
          } catch {
            return null;
          }
        }, candidate);
        if (result) {
          capture = {
            title: await provider.title(),
            playlist: preparePlaylist(result.text, result.base),
          };
          break;
        }
      }
      if (!capture) await provider.waitForTimeout(500);
    }
    if (!capture)
      throw new Error(
        "No supported media playlist captured. Provider may be blocked, require interaction, or use an unsupported server.",
      );
    console.log(
      "Captured media playlist in memory. Closing provider before independent playback.",
    );
    await context.close();
  }
  // A fresh context proves playback does not reuse provider cookies or its document.
  const playbackContext = await browser.newContext();
  const assets = {
    "/": [
      "text/html",
      await readFile(new URL("./player.html", import.meta.url)),
    ],
    "/stream.mjs": [
      "text/javascript",
      await readFile(new URL("./stream.mjs", import.meta.url)),
    ],
    "/hls.js": [
      "text/javascript",
      await readFile(
        new URL("./node_modules/hls.js/dist/hls.min.js", import.meta.url),
      ),
    ],
    "/capture.json": ["application/json", JSON.stringify(capture)],
  };
  await playbackContext.route("https://stream-poc.invalid/**", (route) => {
    const asset = assets[new URL(route.request().url()).pathname];
    return asset
      ? route.fulfill({ contentType: asset[0], body: asset[1] })
      : route.fulfill({ status: 404, body: "Not found" });
  });
  const player = await playbackContext.newPage();
  await player.goto("https://stream-poc.invalid/");
  await player.waitForFunction(
    () =>
      window.poc?.state === "error" ||
      (window.poc?.time > 5 && window.poc?.frames > 0),
    null,
    { timeout: 30000 },
  );
  const result = await player.evaluate(() => window.poc);
  console.log(JSON.stringify(result, null, 2));
  if (result.state === "error")
    throw new Error("Independent playback failed; see diagnostics above");
  console.log(
    "Browser playback demonstrated. Physical TV/provider acceptance remains unverified.",
  );
  if (!headless) {
    console.log(
      "Player ready; unmute using video controls. Close the window to exit.",
    );
    await new Promise((resolve) => browser.on("disconnected", resolve));
  }
} finally {
  await browser.close();
}
