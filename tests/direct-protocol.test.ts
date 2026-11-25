import { expect, it } from "vitest";
import {
  decodeDirectStatus,
  decodeDirectCommands,
} from "../src/platform/directSchemas";
import {
  catalogResultsSchema,
  catalogDetailsSchema,
} from "../src/phone/core/catalogSchemas";
it.each([
  null,
  {},
  { mode: "app", playback: "invalid" },
  {
    mode: "app",
    playback: { playing: true, time: Infinity, duration: 1, muted: false },
  },
  { mode: "app", protocolVersion: 999 },
])("rejects malformed or unsupported status %j", (value) => {
  expect(() => decodeDirectStatus(value)).toThrow();
});
it("accepts bounded native state with nullable optional fields and legacy status", () => {
  expect(
    decodeDirectStatus({
      mode: "provider",
      protocolVersion: 8,
      hostRevision: 2,
      fields: [],
      playback: null,
      nowPlaying: null,
      device: null,
    }),
  ).toMatchObject({
    mode: "provider",
    pairing: null,
    pending: null,
    paired: false,
  });
  expect(decodeDirectStatus({ mode: "app", protocolVersion: 5 })).toMatchObject(
    { mode: "app" },
  );
});
it("rejects malformed command batches before dispatch", () => {
  expect(() =>
    decodeDirectCommands({
      paired: true,
      commands: [{ id: 1, type: "key", key: 3 }],
    }),
  ).toThrow();
  expect(() =>
    decodeDirectCommands({
      paired: true,
      commands: Array(1000).fill({ id: 1, type: "key", key: "Enter" }),
    }),
  ).toThrow();
  expect(
    decodeDirectCommands({
      paired: true,
      hostRevision: 2,
      commands: [{ id: 1, type: "key", key: "Enter" }],
    }).commands[0].key,
  ).toBe("Enter");
});
it("decodes catalog wire nulls but rejects wrong collection shapes", () => {
  expect(
    catalogResultsSchema.parse({
      results: [
        {
          id: 1,
          type: "movie",
          title: "One",
          year: null,
          poster: null,
          rating: null,
        },
      ],
    }).results[0].poster,
  ).toBeUndefined();
  expect(() => catalogResultsSchema.parse({ results: "bad" })).toThrow();
  expect(() =>
    catalogDetailsSchema.parse({
      summary: { id: 1, type: "movie", title: "One" },
      genres: "bad",
    }),
  ).toThrow();
});

it("accepts native command nullable unused fields", () => {
  expect(
    decodeDirectCommands({
      paired: true,
      commands: [
        {
          id: 1,
          type: "key",
          key: "Enter",
          text: null,
          action: null,
          position: null,
          titleType: null,
        },
      ],
    }).commands[0],
  ).toMatchObject({ id: 1, key: "Enter" });
});
