import { readFile, writeFile } from "node:fs/promises";
// A classic deferred IIFE avoids module-loader/CORS assumptions in packaged TV webviews.
const path = new URL("../dist/index.html", import.meta.url);
const html = await readFile(path, "utf8");
await writeFile(
  path,
  html.replace('type="module"', "defer").replaceAll(" crossorigin", ""),
);
