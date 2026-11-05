import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import {
  commandBackspaceLimit,
  commandPositionLimit,
  commandTextLimit,
  directProtocolVersion,
} from "../src/platform/directProtocol";
const source = readFileSync(
  new URL(
    "../native/CineSphere.Direct/Remote/RemoteProtocol.cs",
    import.meta.url,
  ),
  "utf8",
);
function integer(name: string) {
  const match = source.match(new RegExp(`const int ${name} = (\\d+);`));
  if (!match) throw new Error(`RemoteProtocol.${name} is missing`);
  return Number(match[1]);
}
it("keeps the JS and native protocol limits aligned", () => {
  expect(integer("Version")).toBe(directProtocolVersion);
  expect(integer("TextLimit")).toBe(commandTextLimit);
  expect(integer("BackspaceLimit")).toBe(commandBackspaceLimit);
  expect(integer("PositionLimit")).toBe(commandPositionLimit);
  expect(integer("QueueLimit")).toBe(128);
  expect(integer("LaunchLimit")).toBe(4);
  expect(source).toContain("const long CommandLifetimeMs = 2000;");
});
