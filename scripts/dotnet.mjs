import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

export function resolveDotnet() {
  if (process.env.DOTNET_BIN) return process.env.DOTNET_BIN;
  const local = fileURLToPath(
    new URL("../.local/dotnet6/dotnet", import.meta.url),
  );
  return existsSync(local) ? local : "dotnet";
}

// Playwright takes a shell command; quote paths containing spaces or metacharacters.
export function dotnetCommand(args) {
  return [resolveDotnet(), ...args]
    .map((value) => "'" + value.replaceAll("'", "'\\''") + "'")
    .join(" ");
}
