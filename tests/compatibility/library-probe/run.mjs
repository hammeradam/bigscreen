import { build } from "vite";
import { chromium } from "@playwright/test";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname } from "node:path";
await build({
  build: {
    outDir: "artifacts/library-probe-dist",
    rolldownOptions: {
      input: resolve("tests/compatibility/library-probe/index.html"),
    },
  },
});
const root = resolve("artifacts/library-probe-dist");
const server = createServer(async (req, res) => {
  try {
    const path = resolve(root, "." + req.url);
    if (!path.startsWith(root + "/")) {
      res.writeHead(403).end();
      return;
    }
    res.setHeader(
      "Content-Type",
      extname(path) === ".js" ? "text/javascript" : "text/html",
    );
    res.end(await readFile(path));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(
    `http://127.0.0.1:${server.address().port}/tests/compatibility/library-probe/index.html`,
  );
  await page.getByText("validated 0").waitFor();
  await page.getByRole("button", { name: "Increment" }).click();
  await page.getByText("validated 1").waitFor();
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.waitForFunction(() => document.body.dataset.aborted === "true");
  if (errors.length) throw new Error(errors.join("\n"));
  console.log(
    "PASS production IIFE: Query fetch/cancellation, Store selector, Zod decoding; " +
      (await browser.version()),
  );
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
