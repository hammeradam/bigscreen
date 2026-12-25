import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import {
  createManifest,
  digestEntries,
  installCommand,
  parseTizenManifest,
  resolveInstallArtifact,
  runCommand,
  signCommand,
  unsignedReason,
  verifyReleaseManifest,
  verifyServedManifest,
} from "../scripts/release.mjs";

const releaseCli = fileURLToPath(
  new URL("../scripts/release.mjs", import.meta.url),
);

const manifestXml = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns="http://tizen.org/ns/packages" api-version="9.0" package="org.cinesphere.direct" version="0.1.0">`;

const entries = (suffix: string) => [
  { path: "index.html", content: `<html>${suffix}</html>` },
  { path: "assets/app.js", content: `console.log("${suffix}")` },
];

it("reads the package identity from the Tizen manifest", () => {
  expect(parseTizenManifest(manifestXml)).toEqual({
    packageId: "org.cinesphere.direct",
    version: "0.1.0",
  });
  expect(() => parseTizenManifest("<manifest/>")).toThrow(/package/);
});

it("digests content deterministically and ignores file order", () => {
  const first = digestEntries(entries("one"));
  expect(digestEntries([...entries("one")].reverse())).toBe(first);
  expect(digestEntries(entries("two"))).not.toBe(first);
  expect(first).toMatch(/^[a-f0-9]{64}$/);
});

it("builds an identity from content, not just the commit", () => {
  const base = {
    commit: "abc123",
    dirty: false,
    source: entries("source"),
    bundle: entries("bundle"),
    phone: entries("phone"),
    native: entries("native"),
  };
  const first = createManifest(base);
  expect(first.buildId).toMatch(/^[a-f0-9]{16}$/);
  expect(createManifest(base).buildId).toBe(first.buildId);
  expect(createManifest({ ...base, dirty: true }).buildId).not.toBe(
    first.buildId,
  );
  expect(
    createManifest({ ...base, bundle: entries("changed") }).buildId,
  ).not.toBe(first.buildId);
});

it("verifies that a release manifest matches the tagged clean commit", () => {
  const commit = "a".repeat(40);
  const manifest = createManifest({
    commit,
    dirty: false,
    source: entries("source"),
    bundle: entries("bundle"),
    phone: entries("phone"),
    native: entries("native"),
  });
  expect(verifyReleaseManifest(manifest, commit)).toBe(manifest.buildId);
  expect(() => verifyReleaseManifest(manifest, "b".repeat(40))).toThrow(
    /commit/,
  );
  expect(() => verifyReleaseManifest(manifest, "abc123")).toThrow(/full Git/);
  expect(() =>
    verifyReleaseManifest(
      createManifest({
        commit,
        dirty: true,
        source: entries("source"),
        bundle: entries("bundle"),
        phone: entries("phone"),
        native: entries("native"),
      }),
      commit,
    ),
  ).toThrow(/dirty/);
  expect(() =>
    verifyReleaseManifest({ ...manifest, buildId: "0".repeat(16) }, commit),
  ).toThrow(/build id/);
  expect(() =>
    verifyReleaseManifest(
      { ...manifest, bundleDigest: "0".repeat(64) },
      commit,
    ),
  ).toThrow(/build id/);
  expect(() =>
    verifyReleaseManifest({ ...manifest, sourceDigest: "short" }, commit),
  ).toThrow(/sourceDigest/);
  expect(() =>
    verifyReleaseManifest({ ...manifest, schema: 2 }, commit),
  ).toThrow(/schema/);
  expect(() => verifyReleaseManifest(null, commit)).toThrow(/missing/);
});

it("verifies a release manifest through the CLI", () => {
  const { root } = workspace();
  const commit = "c".repeat(40);
  const manifest = createManifest({
    commit,
    dirty: false,
    source: entries("source"),
    bundle: entries("bundle"),
    phone: entries("phone"),
    native: entries("native"),
  });
  const manifestPath = join(root, "build-manifest.json");
  writeFileSync(manifestPath, JSON.stringify(manifest));
  const result = spawnSync(
    process.execPath,
    [
      releaseCli,
      "verify-release-manifest",
      "--manifest",
      manifestPath,
      "--commit",
      commit,
    ],
    { encoding: "utf8" },
  );
  expect(result.status).toBe(0);
  expect(result.stdout).toContain(manifest.buildId);
  const mismatch = spawnSync(
    process.execPath,
    [
      releaseCli,
      "verify-release-manifest",
      "--manifest",
      manifestPath,
      "--commit",
      "d".repeat(40),
    ],
    { encoding: "utf8" },
  );
  expect(mismatch.status).toBe(1);
  expect(mismatch.stderr).toMatch(/does not match release commit/);
});

it("rejects development or unsigned packages as the install artifact", () => {
  const read = () =>
    new TextEncoder().encode("PK\u0003\u0004author-signature.xml");
  const exists = () => true;
  expect(
    unsignedReason("/tmp/CineSphere-Direct-0.1.0-dev.tpk", read, exists),
  ).toMatch(/development/);
  expect(
    unsignedReason(
      "/tmp/CineSphere-Direct-0.1.0.tpk",
      () => new TextEncoder().encode("PK\u0003\u0004no signatures here"),
      exists,
    ),
  ).toMatch(/not signed/);
  expect(
    unsignedReason("/tmp/CineSphere-Direct-0.1.0-signed.tpk", read, exists),
  ).toBeUndefined();
});

it("never falls back from a missing signed artifact to the dev package", () => {
  const read = () => new TextEncoder().encode("author-signature.xml");
  expect(() =>
    resolveInstallArtifact({
      signed: "/tmp/missing-signed.tpk",
      development: "/tmp/CineSphere-Direct-0.1.0-dev.tpk",
      readFile: read,
      exists: () => false,
    }),
  ).toThrow(/signed package not found/);
  expect(() =>
    resolveInstallArtifact({
      signed: "/tmp/CineSphere-Direct-0.1.0-dev.tpk",
      development: "/tmp/CineSphere-Direct-0.1.0-dev.tpk",
      readFile: read,
      exists: () => true,
    }),
  ).toThrow(/development/);
});

it("builds CLI arguments without losing paths that contain spaces", () => {
  const root = "/tmp/build output";
  expect(
    signCommand({
      tizen: "/opt/tizen tools/tizen",
      profile: "bigscreen",
      artifact: `${root}/CineSphere Direct.tpk`,
      outputDir: `${root}/signed output`,
    }),
  ).toEqual([
    "/opt/tizen tools/tizen",
    "package",
    "-t",
    "tpk",
    "-s",
    "bigscreen",
    "-o",
    `${root}/signed output`,
    "--",
    `${root}/CineSphere Direct.tpk`,
  ]);
  expect(
    installCommand({
      tizen: "tizen",
      signed: `${root}/signed.tpk`,
      device: "QE65S90FATXXH",
    }),
  ).toEqual([
    "tizen",
    "install",
    "-n",
    `${root}/signed.tpk`,
    "-t",
    "QE65S90FATXXH",
  ]);
  expect(
    runCommand({
      tizen: "tizen",
      packageId: "org.cinesphere.direct",
      device: "QE65S90FATXXH",
    }),
  ).toEqual([
    "tizen",
    "run",
    "-p",
    "org.cinesphere.direct",
    "-t",
    "QE65S90FATXXH",
  ]);
});

it("verifies the running bundle against the signed manifest", () => {
  const local = createManifest({
    commit: "abc123",
    dirty: false,
    source: entries("source"),
    bundle: entries("bundle"),
    phone: entries("phone"),
    native: entries("native"),
  });
  expect(() =>
    verifyServedManifest(local, { available: true, manifest: local }),
  ).not.toThrow();
  expect(() => verifyServedManifest(local, { available: false })).toThrow(
    /build manifest/,
  );
  expect(() =>
    verifyServedManifest(local, {
      available: true,
      manifest: { ...local, buildId: "0000000000000000" },
    }),
  ).toThrow(/build id/);
  expect(() =>
    verifyServedManifest(local, {
      available: true,
      manifest: { ...local, bundleDigest: "0".repeat(64) },
    }),
  ).toThrow(/bundle digest/);
});

function workspace() {
  const root = mkdtempSync(join(tmpdir(), "release test "));
  const bin = join(root, "fake cli");
  mkdirSync(bin, { recursive: true });
  const log = join(root, "calls.log");
  const fake = join(bin, "tizen");
  writeFileSync(
    fake,
    `#!/bin/sh\nprintf '%s\\n' "$*" >> '${log}'\nexit "\${FAKE_TIZEN_EXIT:-0}"\n`,
  );
  spawnSync("chmod", ["+x", fake]);
  return { root, log, fake };
}

it("signs through the configured CLI and records spaced arguments", () => {
  const { root, log, fake } = workspace();
  const artifact = join(root, "unsigned package.tpk");
  writeFileSync(artifact, "PK author-signature.xml");
  const outputDir = join(root, "signed output");
  const result = spawnSync(
    process.execPath,
    [
      releaseCli,
      "sign",
      "--artifact",
      artifact,
      "--profile",
      "bigscreen",
      "--out",
      outputDir,
      "--tizen",
      fake,
    ],
    { encoding: "utf8" },
  );
  expect(result.status).toBe(0);
  expect(readFileSync(log, "utf8").trim()).toBe(
    `package -t tpk -s bigscreen -o ${outputDir} -- ${artifact}`,
  );
});

it("stops installation when the signed package is not signed", () => {
  const { root, log, fake } = workspace();
  const unsigned = join(root, "CineSphere-Direct-0.1.0-dev.tpk");
  writeFileSync(unsigned, "PK no signatures");
  const result = spawnSync(
    process.execPath,
    [
      releaseCli,
      "install",
      "--signed",
      unsigned,
      "--development",
      unsigned,
      "--device",
      "QE65S90FATXXH",
      "--tizen",
      fake,
    ],
    { encoding: "utf8" },
  );
  expect(result.status).not.toBe(0);
  expect(result.stderr).toMatch(/development/);
  expect(existsSync(log) ? readFileSync(log, "utf8") : "").toBe("");
});

it("propagates a signing failure before any install could run", () => {
  const { root, log, fake } = workspace();
  const artifact = join(root, "unsigned package.tpk");
  writeFileSync(artifact, "PK author-signature.xml");
  const result = spawnSync(
    process.execPath,
    [
      releaseCli,
      "sign",
      "--artifact",
      artifact,
      "--profile",
      "bigscreen",
      "--out",
      join(root, "signed output"),
      "--tizen",
      fake,
    ],
    { encoding: "utf8", env: { ...process.env, FAKE_TIZEN_EXIT: "3" } },
  );
  expect(result.status).toBe(3);
  expect(readFileSync(log, "utf8")).toContain("package -t tpk");
});
