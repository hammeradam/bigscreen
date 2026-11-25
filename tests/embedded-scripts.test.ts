import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Script } from "node:vm";
import { expect, it } from "vitest";
it("parses embedded provider functions and substituted loading-cover variants", () => {
  const root = "native/CineSphere.Direct/Host";
  const data = readFileSync(join(root, "LoadingShapeData.cs"), "utf8")
    .match(/Json = @"((?:""|[^"])*)";/)![1]
    .replace(/""/g, '"');
  const parsed: string[] = [];
  for (const file of readdirSync(root).filter((name) => name.endsWith(".cs"))) {
    const source = readFileSync(join(root, file), "utf8");
    for (const match of source.matchAll(
      /(?:const|readonly) string (\w+) = @"((?:""|[^"])*)";/g,
    )) {
      const body = match[2].replace(/""/g, '"');
      if (!body.trim().startsWith("(function")) continue;
      const script = body.replace("__MATERIAL_LOADING_DATA__", data);
      expect(() => new Script(script)).not.toThrow();
      expect(() => new Script(`${script}(42)`)).not.toThrow();
      parsed.push(`${file}:${match[1]}`);
    }
  }
  expect(parsed).toEqual(
    expect.arrayContaining([
      "StreamCapture.cs:Script",
      "StreamCapture.cs:CoverScriptTemplate",
      "VidyCapture.cs:Script",
      "VidLinkCapture.cs:Script",
    ]),
  );
  const cursor = readFileSync(
    "native/CineSphere.Direct/res/provider-input.js",
    "utf8",
  );
  expect(() => new Script(cursor)).not.toThrow();
});
