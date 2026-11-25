import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  copyFileSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { expect, it } from "vitest";
function fixture() {
  const root = mkdtempSync(join(tmpdir(), "cinesphere-package-"));
  for (const dir of [
    "scripts",
    "bin",
    "native/CineSphere.Direct/bin/Release/net6.0-tizen8.0",
    "dist",
    "dist-phone",
  ])
    mkdirSync(join(root, dir), { recursive: true });
  for (const name of ["build-direct.sh", "build-tv.sh", "package-common.sh"])
    copyFileSync(`scripts/${name}`, join(root, "scripts", name));
  writeFileSync(
    join(root, "native/CineSphere.Direct/tizen-manifest.xml"),
    '<manifest package="org.cinesphere.custom" version="2.3.4"/>',
  );
  for (const name of [
    "CineSphere.Direct.dll",
    "org.cinesphere.custom-2.3.4.tpk",
  ])
    writeFileSync(
      join(root, "native/CineSphere.Direct/bin/Release/net6.0-tizen8.0", name),
      "fixture",
    );
  writeFileSync(join(root, "dist/index.html"), "TV");
  writeFileSync(join(root, "dist-phone/index.html"), "Phone");
  for (const command of ["npm", "dotnet", "node", "unzip", "tizen", "sdb"])
    writeFileSync(
      join(root, "bin", command),
      `#!/bin/sh\nprintf '%s\\n' '${command}' "$@" >> "$BUILD_LOG"\n${command === "unzip" ? "echo build-manifest.json" : command === "node" ? '[ "$2" != sign ] || exit 7' : ":"}\n`,
      { mode: 0o755 },
    );
  const log = join(root, "commands.log");
  return {
    root,
    log,
    run: (script: string, args: string[] = [], missing = false) =>
      spawnSync("/bin/sh", [join(root, "scripts", script), ...args], {
        encoding: "utf8",
        env: {
          ...process.env,
          PATH: `${join(root, "bin")}:${process.env.PATH}`,
          DIRECT_DOTNET: missing
            ? join(root, "missing")
            : join(root, "bin/dotnet"),
          BUILD_LOG: log,
        },
      }),
    close: () => rmSync(root, { recursive: true, force: true }),
  };
}
it.each(["build-direct.sh", "build-tv.sh"])(
  "%s derives version and builds without device commands",
  (script) => {
    const f = fixture();
    try {
      const result = f.run(
        script,
        script === "build-tv.sh" ? ["--no-sign"] : [],
      );
      expect(result.status, result.stderr).toBe(0);
      expect(
        readFileSync(
          join(f.root, "artifacts/CineSphere-Direct-2.3.4-dev.tpk"),
          "utf8",
        ),
      ).toBe("fixture");
      expect(
        readFileSync(
          join(f.root, "native/CineSphere.Direct/res/phone/index.html"),
          "utf8",
        ),
      ).toBe("Phone");
      expect(readFileSync(f.log, "utf8")).not.toMatch(/^(sdb|tizen)$/m);
    } finally {
      f.close();
    }
  },
);
it("refuses a missing SDK and stops on signing failure before device commands", () => {
  const f = fixture();
  try {
    expect(f.run("build-direct.sh", [], true).status).not.toBe(0);
    expect(f.run("build-tv.sh", ["--no-deploy"]).status).toBe(7);
    expect(readFileSync(f.log, "utf8")).not.toMatch(/^sdb$/m);
  } finally {
    f.close();
  }
});
