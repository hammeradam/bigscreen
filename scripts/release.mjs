#!/usr/bin/env node
// Release identity and signing/installation checks. Everything here is
// deterministic: the same source and artifacts produce the same build ID, so a
// running TV can be compared with the package that was installed.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));

export function parseTizenManifest(xml) {
  const tag = xml.match(/<manifest\b[^>]*>/);
  if (!tag) throw new Error("Tizen manifest is missing its manifest element");
  const packageMatch = tag[0].match(/\spackage="([^"]+)"/);
  const versionMatch = tag[0].match(/\sversion="([^"]+)"/);
  if (!packageMatch || !versionMatch)
    throw new Error("Tizen manifest is missing its package or version");
  return { packageId: packageMatch[1], version: versionMatch[1] };
}

function bytesOf(content) {
  return typeof content === "string" ? Buffer.from(content) : content;
}

export function digestEntries(entries) {
  const hash = createHash("sha256");
  const sorted = [...entries].sort((a, b) =>
    Buffer.compare(Buffer.from(a.path), Buffer.from(b.path)),
  );
  for (const entry of sorted) {
    const content = bytesOf(entry.content);
    hash.update(entry.path);
    hash.update("\0");
    hash.update(String(content.byteLength));
    hash.update("\0");
    hash.update(content);
  }
  return hash.digest("hex");
}

function identityInput(input) {
  return {
    edition: "direct",
    commit: input.commit,
    dirty: input.dirty,
    sourceDigest: digestEntries(input.source),
    bundleDigest: digestEntries(input.bundle),
    phoneDigest: digestEntries(input.phone),
    nativeDigest: digestEntries(input.native),
  };
}

function identityBuildId(identity) {
  return createHash("sha256")
    .update(JSON.stringify(identity))
    .digest("hex")
    .slice(0, 16);
}

export function createManifest(input) {
  const identity = identityInput(input);
  return { schema: 1, ...identity, buildId: identityBuildId(identity) };
}

const digestPattern = /^[a-f0-9]{64}$/;
const commitPattern = /^[a-f0-9]{40}$/;

export function verifyReleaseManifest(manifest, expectedCommit) {
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest))
    throw new Error("release build manifest is missing");
  if (manifest.schema !== 1)
    throw new Error(`unsupported build manifest schema ${manifest.schema}`);
  if (manifest.edition !== "direct")
    throw new Error(`unexpected build manifest edition ${manifest.edition}`);
  if (typeof expectedCommit !== "string" || !commitPattern.test(expectedCommit))
    throw new Error("expected release commit must be a full Git SHA");
  if (manifest.commit !== expectedCommit)
    throw new Error(
      `build manifest commit ${manifest.commit ?? "(missing)"} does not match release commit ${expectedCommit}`,
    );
  if (manifest.dirty !== false)
    throw new Error("build manifest records a dirty working tree");
  const identity = {
    edition: manifest.edition,
    commit: manifest.commit,
    dirty: manifest.dirty,
    sourceDigest: manifest.sourceDigest,
    bundleDigest: manifest.bundleDigest,
    phoneDigest: manifest.phoneDigest,
    nativeDigest: manifest.nativeDigest,
  };
  for (const key of [
    "sourceDigest",
    "bundleDigest",
    "phoneDigest",
    "nativeDigest",
  ]) {
    if (!digestPattern.test(identity[key] ?? ""))
      throw new Error(`build manifest ${key} is invalid`);
  }
  const expectedBuildId = identityBuildId(identity);
  if (manifest.buildId !== expectedBuildId)
    throw new Error(
      `build manifest build id ${manifest.buildId ?? "(missing)"} does not match its identity ${expectedBuildId}`,
    );
  return manifest.buildId;
}

export function unsignedReason(
  path,
  readFile = readFileSync,
  exists = existsSync,
) {
  if (/-dev\.tpk$/i.test(path))
    return `refusing the development package ${path}; select the signed artifact`;
  if (!exists(path)) return `signed package not found: ${path}`;
  const content = Buffer.from(readFile(path));
  if (
    !content.includes("author-signature.xml") &&
    !content.includes("signature1.xml")
  )
    return `package is not signed: ${path}`;
  return undefined;
}

export function resolveInstallArtifact(input) {
  if (input.signed === input.development)
    return void raise(
      `refusing the development package ${input.signed}; select the signed artifact`,
    );
  const reason = unsignedReason(
    input.signed,
    input.readFile ?? readFileSync,
    input.exists ?? existsSync,
  );
  if (reason) raise(reason);
  return input.signed;
}

function raise(message) {
  throw new Error(message);
}

export function verifyServedManifest(local, served) {
  if (!served || served.available !== true || !served.manifest)
    throw new Error("the TV did not serve a build manifest");
  const remote = served.manifest;
  const fields = [
    ["build id", "buildId"],
    ["source digest", "sourceDigest"],
    ["bundle digest", "bundleDigest"],
    ["phone digest", "phoneDigest"],
    ["native digest", "nativeDigest"],
  ];
  for (const [label, key] of fields)
    if (local[key] !== remote[key])
      throw new Error(
        `served ${label} ${remote[key] ?? "(missing)"} does not match the signed package ${local[key]}`,
      );
}

export function signCommand(input) {
  return [
    input.tizen,
    "package",
    "-t",
    "tpk",
    "-s",
    input.profile,
    "-o",
    input.outputDir,
    "--",
    input.artifact,
  ];
}

export function installCommand(input) {
  return [input.tizen, "install", "-n", input.signed, "-t", input.device];
}

export function runCommand(input) {
  return [input.tizen, "run", "-p", input.packageId, "-t", input.device];
}

export function forwardCommand(input) {
  return [
    input.sdb,
    "-s",
    input.serial,
    "forward",
    `tcp:${input.localPort}`,
    "tcp:9376",
  ];
}

function run(argv) {
  const result = spawnSync(argv[0], argv.slice(1), { stdio: "inherit" });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

function walk(directory, base = directory, entries = []) {
  if (!existsSync(directory)) return entries;
  for (const name of readdirSync(directory).sort()) {
    const path = join(directory, name);
    const stat = statSync(path);
    if (stat.isDirectory()) {
      walk(path, base, entries);
    } else if (stat.isFile()) {
      entries.push({
        path: relative(base, path).split(sep).join("/"),
        content: readFileSync(path),
      });
    }
  }
  return entries;
}

function treeEntries(directory, excluded = []) {
  return walk(directory).filter(
    (entry) =>
      !excluded.some(
        (prefix) =>
          entry.path === prefix || entry.path.startsWith(prefix + "/"),
      ),
  );
}

function sourceEntries(projectRoot) {
  const parts = [
    "src",
    "scripts",
    "package.json",
    "tsconfig.json",
    "vite.config.ts",
    "vite.phone.config.ts",
    "index.html",
  ];
  const nativeSource = treeEntries(
    join(projectRoot, "native/CineSphere.Direct"),
    ["bin", "obj", "res/app", "res/phone"],
  ).map((entry) => ({
    path: "native/CineSphere.Direct/" + entry.path,
    content: entry.content,
  }));
  const entries = [];
  for (const part of parts) {
    const path = join(projectRoot, part);
    if (!existsSync(path)) continue;
    if (statSync(path).isDirectory())
      entries.push(
        ...treeEntries(path).map((entry) => ({
          path: part + "/" + entry.path,
          content: entry.content,
        })),
      );
    else entries.push({ path: part, content: readFileSync(path) });
  }
  return [...entries, ...nativeSource].sort((a, b) =>
    a.path.localeCompare(b.path),
  );
}

function gitIdentity(projectRoot) {
  const commit = spawnSync("git", ["rev-parse", "HEAD"], {
    cwd: projectRoot,
    encoding: "utf8",
  });
  const status = spawnSync("git", ["status", "--porcelain"], {
    cwd: projectRoot,
    encoding: "utf8",
  });
  return {
    commit: commit.status === 0 ? commit.stdout.trim() : "unknown",
    dirty: status.status !== 0 || status.stdout.trim().length > 0,
  };
}

function nativeEntries(projectRoot, explicit) {
  if (explicit) {
    if (!existsSync(explicit)) return [];
    return [{ path: "CineSphere.Direct.dll", content: readFileSync(explicit) }];
  }
  const assembly = join(
    projectRoot,
    "native/CineSphere.Direct/bin/Release/net6.0-tizen8.0/CineSphere.Direct.dll",
  );
  if (!existsSync(assembly)) return [];
  return [{ path: "CineSphere.Direct.dll", content: readFileSync(assembly) }];
}

function option(args, name, fallback) {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && index + 1 < args.length ? args[index + 1] : fallback;
}

function flag(args, name) {
  return args.includes(`--${name}`);
}

function requireOption(args, name) {
  const value = option(args, name);
  if (!value) throw new Error(`--${name} is required`);
  return value;
}

function printAndExit(message, code = 0) {
  if (message) console.error(message);
  process.exit(code);
}

function commandSign(args) {
  const tizen = option(args, "tizen", process.env.TIZEN_CLI || "tizen");
  const artifact = requireOption(args, "artifact");
  const profile = requireOption(args, "profile");
  const outputDir = requireOption(args, "out");
  const name = option(args, "name");
  mkdirSync(outputDir, { recursive: true });
  const status = run(
    signCommand({
      tizen,
      profile,
      artifact,
      outputDir,
    }),
  );
  if (status !== 0) return status;
  const produced = join(outputDir, basename(artifact));
  if (name && existsSync(produced)) renameSync(produced, join(outputDir, name));
  return 0;
}

function commandInstall(args) {
  const tizen = option(args, "tizen", process.env.TIZEN_CLI || "tizen");
  const signed = requireOption(args, "signed");
  const development = option(args, "development", "");
  const device = requireOption(args, "device");
  try {
    resolveInstallArtifact({ signed, development });
  } catch (error) {
    printAndExit(`error: ${error.message}`, 1);
  }
  return run(installCommand({ tizen, signed, device }));
}

function commandRun(args) {
  const tizen = option(args, "tizen", process.env.TIZEN_CLI || "tizen");
  const packageId = requireOption(args, "package");
  const device = requireOption(args, "device");
  return run(runCommand({ tizen, packageId, device }));
}

function commandForward(args) {
  const sdb = option(args, "sdb", process.env.SDB_CLI || "sdb");
  const serial = requireOption(args, "serial");
  const localPort = Number(option(args, "port", "19376"));
  return run(forwardCommand({ sdb, serial, localPort }));
}

async function commandVerify(args) {
  const manifestPath = requireOption(args, "manifest");
  const url = requireOption(args, "url").replace(/\/$/, "");
  const local = JSON.parse(readFileSync(manifestPath, "utf8"));
  const response = await fetch(`${url}/tv/build`, {
    headers: { "X-CineSphere-TV": "1" },
  });
  if (!response.ok)
    throw new Error(`GET /tv/build returned HTTP ${response.status}`);
  const served = await response.json();
  verifyServedManifest(local, served);
  console.log(`verified build ${local.buildId} on ${url}`);
  return 0;
}

function commandManifest(args) {
  const projectRoot = resolve(option(args, "root", root));
  const out = requireOption(args, "out");
  const git = gitIdentity(projectRoot);
  const commit = option(args, "commit", git.commit);
  const dirty = flag(args, "dirty")
    ? true
    : flag(args, "clean")
      ? false
      : git.dirty;
  const manifest = createManifest({
    commit,
    dirty,
    source: sourceEntries(projectRoot),
    bundle: treeEntries(join(projectRoot, "dist")),
    phone: treeEntries(join(projectRoot, "dist-phone")),
    native: nativeEntries(projectRoot, option(args, "native")),
  });
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(manifest, null, 2) + "\n");
  console.log(manifest.buildId);
  return 0;
}

function commandVerifyReleaseManifest(args) {
  const manifestPath = requireOption(args, "manifest");
  const commit = requireOption(args, "commit");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const buildId = verifyReleaseManifest(manifest, commit);
  console.log(`release manifest ok: build ${buildId} at ${commit}`);
  return 0;
}

function commandRollback(args) {
  const signed = requireOption(args, "signed");
  const directory = requireOption(args, "dir");
  const manifest = option(args, "manifest");
  if (!existsSync(signed)) {
    console.log("no previous signed package to preserve");
    return 0;
  }
  mkdirSync(directory, { recursive: true });
  copyFileSync(signed, join(directory, basename(signed)));
  if (manifest && existsSync(manifest))
    copyFileSync(manifest, join(directory, "build-manifest.json"));
  console.log(join(directory, basename(signed)));
  return 0;
}

function commandCheckSigned(args) {
  const path = requireOption(args, "path");
  const reason = unsignedReason(path);
  if (reason) {
    console.error(reason);
    return 1;
  }
  console.log(`signed: ${path}`);
  return 0;
}

const commands = {
  sign: commandSign,
  install: commandInstall,
  run: commandRun,
  forward: commandForward,
  verify: commandVerify,
  "verify-release-manifest": commandVerifyReleaseManifest,
  manifest: commandManifest,
  rollback: commandRollback,
  "check-signed": commandCheckSigned,
};

async function main() {
  const [name, ...args] = process.argv.slice(2);
  if (!commands[name]) {
    console.error(
      "usage: node scripts/release.mjs <sign|install|run|forward|verify|verify-release-manifest|manifest|rollback|check-signed> [options]",
    );
    process.exit(2);
  }
  try {
    process.exit(await commands[name](args));
  } catch (error) {
    console.error(`error: ${error.message}`);
    process.exit(1);
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  await main();
