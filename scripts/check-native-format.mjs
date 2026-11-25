import { spawnSync } from "node:child_process";
import { resolveDotnet } from "./dotnet.mjs";
// Establish a scoped formatter baseline without rewriting legacy native files.
const result = spawnSync(
  resolveDotnet(),
  [
    "format",
    "whitespace",
    "native/direct-tests/Direct.Tests.csproj",
    "--no-restore",
    "--verify-no-changes",
    "--include",
    "native/CineSphere.Direct/Host/CapturedStreamSession.cs",
    "native/CineSphere.Direct/Catalog/CatalogRoutes.cs",
    "native/CineSphere.Direct/Host/NetworkDeviceControls.cs",
  ],
  { stdio: "inherit" },
);
if (result.error) console.error(result.error.message);
if (result.status !== 0) process.exit(result.status ?? 1);
