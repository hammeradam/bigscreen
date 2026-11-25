import "./check-native-format.mjs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolveDotnet } from "./dotnet.mjs";

for (const project of [
  "native/direct-tests/Direct.Tests.csproj",
  "native/tests/Cursor.Tests.csproj",
]) {
  const result = spawnSync(
    resolveDotnet(),
    ["run", "--project", project, "--property:TreatWarningsAsErrors=true"],
    {
      cwd: fileURLToPath(new URL("../", import.meta.url)),
      stdio: "inherit",
    },
  );
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) process.exit(result.status ?? 1);
}
