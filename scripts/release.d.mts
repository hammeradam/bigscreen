export interface DigestEntry {
  path: string;
  content: string | Uint8Array;
}

export interface BuildManifest {
  schema: 1;
  edition: "direct";
  buildId: string;
  commit: string;
  dirty: boolean;
  sourceDigest: string;
  bundleDigest: string;
  phoneDigest: string;
  nativeDigest: string;
}

export function parseTizenManifest(xml: string): {
  packageId: string;
  version: string;
};

export function digestEntries(entries: DigestEntry[]): string;

export function createManifest(input: {
  commit: string;
  dirty: boolean;
  source: DigestEntry[];
  bundle: DigestEntry[];
  phone: DigestEntry[];
  native: DigestEntry[];
}): BuildManifest;

export function unsignedReason(
  path: string,
  readFile?: (path: string) => Uint8Array,
  exists?: (path: string) => boolean,
): string | undefined;

export function resolveInstallArtifact(input: {
  signed: string;
  development: string;
  readFile?: (path: string) => Uint8Array;
  exists?: (path: string) => boolean;
}): string;

export function verifyReleaseManifest(
  manifest: unknown,
  expectedCommit: string,
): string;

export function verifyServedManifest(
  local: BuildManifest,
  served: unknown,
): void;

export function signCommand(input: {
  tizen: string;
  profile: string;
  artifact: string;
  outputDir: string;
}): string[];

export function installCommand(input: {
  tizen: string;
  signed: string;
  device: string;
}): string[];

export function runCommand(input: {
  tizen: string;
  packageId: string;
  device: string;
}): string[];

export function forwardCommand(input: {
  sdb: string;
  serial: string;
  localPort: number;
}): string[];
