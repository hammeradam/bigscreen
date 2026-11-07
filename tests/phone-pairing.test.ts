import { describe, expect, it } from "vitest";
import { parsePairingCode } from "../src/phone/core/pairing";

const challenge = "0123456789abcdef0123456789abcdef0123456789abcdef";

describe("parsePairingCode", () => {
  it("reads the challenge from a pairing URL fragment", () => {
    expect(
      parsePairingCode(`http://192.168.1.87:9376/#pair=${challenge}`),
    ).toBe(challenge);
  });

  it("reads the challenge from a pairing URL query", () => {
    expect(
      parsePairingCode(`http://192.168.1.87:9376/?pair=${challenge}`),
    ).toBe(challenge);
  });

  it("accepts a bare challenge", () => {
    expect(parsePairingCode(challenge)).toBe(challenge);
  });

  it("trims surrounding whitespace", () => {
    expect(parsePairingCode(`  ${challenge}\n`)).toBe(challenge);
  });

  it("rejects a URL without a pairing code", () => {
    expect(parsePairingCode("http://192.168.1.87:9376/")).toBeNull();
  });

  it("rejects a malformed challenge", () => {
    expect(parsePairingCode("not-a-code")).toBeNull();
    expect(parsePairingCode(challenge.slice(0, -1))).toBeNull();
    expect(parsePairingCode(`${challenge}g`)).toBeNull();
  });

  it("rejects non-HTTP URL schemes", () => {
    expect(parsePairingCode(`javascript:#pair=${challenge}`)).toBeNull();
  });
});
