import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const warm = process.argv.includes("--warm");
assert(
  process.argv.slice(2).every((arg) => arg === "--warm"),
  "Usage: npm run check:turbo [-- --warm]",
);
const cachedTasks = [
  "check:types",
  "lint",
  "check:format",
  "test",
  "build:web",
  "bundle:phone",
];
const checks = [];
const report = { mode: warm ? "warm" : "isolated", status: "running", checks };
const env = {
  ...process.env,
  TURBO_TELEMETRY_DISABLED: "1",
  TURBO_CACHE: "local:rw",
};
const turbo = join(root, "node_modules/turbo/bin/turbo");

function command(executable, args, cwd) {
  const result = spawnSync(executable, args, {
    cwd,
    env,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  assert.ifError(result.error);
  assert.equal(
    result.status,
    0,
    `${executable} ${args.join(" ")} failed:\n${result.stdout}\n${result.stderr}`,
  );
  return result.stdout;
}
function dry(cwd) {
  const data = JSON.parse(
    command(
      process.execPath,
      [turbo, "run", ...cachedTasks, "check:browsers", "--dry=json"],
      cwd,
    ),
  );
  return Object.fromEntries(data.tasks.map((task) => [task.task, task]));
}
function scriptClosure(scripts, name, seen = new Set()) {
  if (seen.has(name)) return [];
  seen.add(name);
  const source = scripts[name] ?? "";
  const nested = [...source.matchAll(/npm run ([\w:-]+)/g)].map(
    ([, ref]) => ref,
  );
  return [
    source,
    ...nested.flatMap((ref) => scriptClosure(scripts, ref, seen)),
  ];
}
async function check(name, action) {
  await action();
  checks.push(name);
  console.log(`PASS ${name}`);
}
async function execute(cwd, tasks) {
  const runDir = join(cwd, ".turbo/runs");
  const before = new Set(await readdir(runDir).catch(() => []));
  command(process.execPath, [turbo, "run", ...tasks, "--summarize"], cwd);
  const added = (await readdir(runDir)).filter(
    (name) => !before.has(name) && name.endsWith(".json"),
  );
  assert.equal(added.length, 1, "Expected one Turbo run summary");
  const summary = JSON.parse(await readFile(join(runDir, added[0]), "utf8"));
  report.runs ??= [];
  report.runs.push(
    summary.tasks.map(({ task, hash, cache }) => ({
      task,
      hash,
      status: cache.status,
    })),
  );
  return summary.tasks;
}
async function digests(dir) {
  const files = await readdir(dir, { recursive: true, withFileTypes: true });
  const result = {};
  for (const entry of files) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    result[relative(dir, path)] = createHash("sha256")
      .update(await readFile(path))
      .digest("hex");
  }
  assert(Object.keys(result).length > 0, `Empty output: ${dir}`);
  return result;
}
async function probe(cwd, path, changed, stable = []) {
  const before = dry(cwd);
  const target = join(cwd, path);
  const original = await readFile(target).catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return null;
  });
  try {
    await writeFile(
      target,
      Buffer.concat([original ?? Buffer.alloc(0), Buffer.from("\n")]),
    );
    const after = dry(cwd);
    for (const name of changed)
      assert.notEqual(
        after[name].hash,
        before[name].hash,
        `${path} must invalidate ${name}`,
      );
    for (const name of stable)
      assert.equal(
        after[name].hash,
        before[name].hash,
        `${path} must preserve ${name}`,
      );
  } finally {
    if (original === null) await rm(target);
    else await writeFile(target, original);
  }
}
async function auditImports(cwd, task, config, entryRoot) {
  const inputs = dry(cwd)[task].inputs;
  await build({
    root: join(cwd, entryRoot),
    configFile: join(cwd, config),
    logLevel: "silent",
    build: { write: false },
    plugins: [
      {
        name: "verify-turbo-source-coverage",
        generateBundle() {
          let checked = 0;
          for (const id of this.getModuleIds()) {
            const path = id.split("?")[0];
            if (!path.startsWith(cwd + sep)) continue;
            const name = relative(cwd, path).split(sep).join("/");
            if (name.startsWith("node_modules/")) continue;
            checked++;
            // Turbo always hashes root package metadata globally.
            assert(
              name in inputs ||
                ["package.json", "package-lock.json"].includes(name),
              `${task} imports ${name} outside its cache inputs`,
            );
          }
          assert(
            checked > 0,
            `${task} import audit did not inspect any modules`,
          );
        },
      },
    ],
  });
}
async function copyInput(source, target) {
  await cp(source, target, { dereference: true }).catch((error) => {
    // Tracked files may be deleted in the working tree but still listed by Git.
    if (error.code !== "ENOENT") throw error;
  });
}
async function isolated() {
  const cwd = await realpath(
    await mkdtemp(join(tmpdir(), "cinesphere-turbo-")),
  );
  try {
    // Copy only repository inputs, including local edits, excluding ignored outputs and local environment files.
    const files = new Set(
      command(
        "git",
        ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
        root,
      )
        .split("\0")
        .filter(Boolean),
    );
    for (const name of files) {
      const target = resolve(cwd, name);
      assert(target.startsWith(cwd + sep), `Unsafe snapshot path: ${name}`);
      await mkdir(dirname(target), { recursive: true });
      await copyInput(join(root, name), target);
    }
    await symlink(
      join(root, "node_modules"),
      join(cwd, "node_modules"),
      "junction",
    );
    await check("snapshot symlinks cannot modify original inputs", async () => {
      const dir = join(cwd, ".turbo/snapshot-probe");
      await mkdir(dir, { recursive: true });
      const original = join(dir, "original.css");
      const link = join(dir, "link.css");
      const copy = join(dir, "copy.css");
      try {
        await writeFile(original, "original");
        await symlink(original, link);
        await copyInput(link, copy);
        await writeFile(copy, "changed");
        assert.equal(await readFile(original, "utf8"), "original");
      } finally {
        await rm(dir, { recursive: true });
      }
    });
    await check("phone-only edits preserve TV bundle", () =>
      probe(cwd, "src/phone/phone.css", ["bundle:phone"], ["build:web"]),
    );
    await check("TV-only edits preserve phone bundle", () =>
      probe(cwd, "src/styles/base.css", ["build:web"], ["bundle:phone"]),
    );
    await check("shared protocol invalidates both bundles", () =>
      probe(cwd, "src/platform/directProtocol.ts", [
        "build:web",
        "bundle:phone",
        "check:types",
        "test",
      ]),
    );
    await check("documentation edits preserve cached checks and bundles", () =>
      probe(cwd, "README.md", [], cachedTasks),
    );
    await check("test-only edits preserve both bundles", () =>
      probe(
        cwd,
        "tests/catalog.test.ts",
        ["check:types", "test"],
        ["build:web", "bundle:phone"],
      ),
    );
    await check("public assets invalidate TV only", () =>
      probe(cwd, "public/favicon.svg", ["build:web"], ["bundle:phone"]),
    );
    await check("tsconfig invalidates types and both bundles", () =>
      probe(cwd, "tsconfig.json", ["check:types", "build:web", "bundle:phone"]),
    );
    await check("finalizer invalidates TV only", () =>
      probe(cwd, "scripts/finalize-build.mjs", ["build:web"], ["bundle:phone"]),
    );
    await check("native contract invalidates unit tests", () =>
      probe(
        cwd,
        "native/CineSphere.Direct/Remote/RemoteProtocol.cs",
        ["test"],
        ["build:web", "bundle:phone"],
      ),
    );
    await check("generated native sources preserve cached tasks", async () => {
      for (const output of ["obj", "bin"]) {
        const dir = join("native/direct-tests", output, "cache-probe");
        await mkdir(join(cwd, dir), { recursive: true });
        await probe(cwd, join(dir, "Generated.cs"), [], cachedTasks);
      }
    });
    await check("embedded provider scripts invalidate unit tests", () =>
      probe(
        cwd,
        "native/CineSphere.Direct/res/provider-input.js",
        ["test"],
        ["build:web", "bundle:phone"],
      ),
    );
    await check("lint configuration invalidates lint", () =>
      probe(cwd, "eslint.config.mjs", ["lint"]),
    );
    await check("format configuration invalidates formatting", () =>
      probe(cwd, ".editorconfig", ["check:format"]),
    );
    await check("ignore configuration invalidates formatting", () =>
      probe(cwd, ".gitignore", ["check:format"]),
    );
    await check(
      "ignored local directories preserve cached checks",
      async () => {
        const paths = [
          ".worktrees/cache-probe/src/probe.ts",
          ".worktrees/cache-probe/.editorconfig",
          "artifacts/cache-probe/probe.ts",
          "artifacts/cache-probe/.editorconfig",
          "experiments/cache-probe/node_modules/probe/index.js",
          "experiments/cache-probe/node_modules/probe/.prettierignore",
          "experiments/cache-probe/node_modules/probe/prettier.config.js",
        ];
        for (const path of paths)
          await mkdir(dirname(join(cwd, path)), { recursive: true });
        for (const path of paths)
          await probe(cwd, path, [], ["lint", "check:format"]);
      },
    );
    await check("TV environment files invalidate only the TV bundle", () =>
      probe(
        cwd,
        ".env.turbo-probe",
        ["build:web"],
        ["bundle:phone", "check:types", "lint", "check:format", "test"],
      ),
    );
    await check("phone environment files invalidate phone only", () =>
      probe(cwd, "src/phone/.env.turbo-probe", ["bundle:phone"], ["build:web"]),
    );
    await check("VITE environment invalidates bundles", () => {
      const before = dry(cwd);
      const original = env.VITE_TURBO_CACHE_PROBE;
      try {
        env.VITE_TURBO_CACHE_PROBE = `${original ?? ""}-probe`;
        const after = dry(cwd);
        for (const name of ["build:web", "bundle:phone"])
          assert.notEqual(before[name].hash, after[name].hash);
      } finally {
        if (original === undefined) delete env.VITE_TURBO_CACHE_PROBE;
        else env.VITE_TURBO_CACHE_PROBE = original;
      }
    });
    await check("browser/native sequencing and uncached execution", () => {
      const tasks = dry(cwd);
      for (const name of ["check:browsers", "test:native"])
        assert.equal(tasks[name].resolvedTaskDefinition.cache, false);
      assert.deepEqual([...tasks["check:browsers"].dependencies].sort(), [
        "build:web",
        "bundle:phone",
        "check:types",
        "test:native",
      ]);
      assert(
        !Object.keys(tasks).some((name) =>
          /^(release:|build:tv|build:direct|reminders:)/.test(name),
        ),
      );
      const pkg = JSON.parse(
        command(
          process.execPath,
          ["-p", "JSON.stringify(require('./package.json'))"],
          cwd,
        ),
      );
      assert.match(pkg.scripts.build, /check:types/);
      assert.deepEqual(
        pkg.scripts["check:cached"].split(" ").slice(2),
        cachedTasks,
      );
      const browserCommands = scriptClosure(pkg.scripts, "check:browsers");
      const browserText = browserCommands.join("\n");
      assert(
        browserCommands.every((source) => !/\bturbo\b/.test(source)),
        "check:browsers must not nest Turbo invocations",
      );
      assert.match(browserText, /playwright test\b/);
      assert.match(browserText, /playwright\.production\.config\.ts/);
      assert.match(browserText, /playwright\.direct\.config\.ts/);
      const productionText = scriptClosure(pkg.scripts, "test:production").join(
        "\n",
      );
      assert.match(productionText, /build:web/);
      assert.match(productionText, /playwright\.production\.config\.ts/);
      const directText = scriptClosure(pkg.scripts, "test:direct").join("\n");
      assert.match(directText, /build:web/);
      assert.match(directText, /bundle:phone/);
      assert.match(directText, /playwright\.direct\.config\.ts/);
    });
    await check("TV import graph is covered by cache inputs", () =>
      auditImports(cwd, "build:web", "vite.config.ts", "."),
    );
    await check("phone import graph is covered by cache inputs", () =>
      auditImports(cwd, "bundle:phone", "vite.phone.config.ts", "src/phone"),
    );
    await check("undeclared repository imports are rejected", async () => {
      const entry = join(cwd, "src/main.tsx");
      const extra = join(cwd, "cache-audit-probe.ts");
      const original = await readFile(entry);
      try {
        await writeFile(extra, 'console.info("cache audit fixture");\n');
        await writeFile(
          entry,
          Buffer.concat([
            original,
            Buffer.from('\nimport "../cache-audit-probe";\n'),
          ]),
        );
        await assert.rejects(
          () => auditImports(cwd, "build:web", "vite.config.ts", "."),
          /imports cache-audit-probe.ts outside its cache inputs/,
        );
      } finally {
        await writeFile(entry, original);
        await rm(extra);
      }
    });
    await check("cold bundle builds execute", async () => {
      const tasks = await execute(cwd, ["build:web", "bundle:phone"]);
      assert.equal(tasks.length, 2);
      for (const task of tasks) assert.equal(task.cache.status, "MISS");
    });
    await check("warm bundle builds hit cache", async () => {
      for (const task of await execute(cwd, ["build:web", "bundle:phone"]))
        assert.equal(task.cache.status, "HIT");
    });
    const outputs = ["dist", "dist-phone"];
    const before = await Promise.all(
      outputs.map((name) => digests(join(cwd, name))),
    );
    await check(
      "missing outputs restore byte-identical bundles from cache",
      async () => {
        for (const name of outputs)
          await rm(join(cwd, name), { recursive: true });
        for (const task of await execute(cwd, ["build:web", "bundle:phone"]))
          assert.equal(task.cache.status, "HIT");
        for (const [index, name] of outputs.entries())
          assert.deepEqual(await digests(join(cwd, name)), before[index]);
      },
    );
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
try {
  if (warm) {
    await check("all cacheable tasks are warm in this checkout", async () => {
      const tasks = dry(root);
      for (const name of cachedTasks)
        assert.equal(
          tasks[name].cache.status,
          "HIT",
          `${name} is cold; run npm run check first`,
        );
      for (const task of await execute(root, cachedTasks))
        assert.equal(task.cache.status, "HIT", `${task.task} missed cache`);
    });
  } else await isolated();
  report.status = "passed";
} catch (error) {
  report.status = "failed";
  report.error = error.message;
  console.error(error);
  process.exitCode = 1;
} finally {
  const path = join(
    root,
    `.turbo/cache-verification${warm ? "-warm" : ""}.json`,
  );
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(report, null, 2) + "\n");
  console.log(`Verification report: ${path}`);
}
