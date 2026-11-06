import { expect, it } from "vitest";
import { samePhoneState } from "../src/features/phone/controller";
const status = {
  protocolVersion: 5,
  hostRevision: 4,
  pairing: null,
  pending: null,
  paired: true,
  phoneName: "Living room",
  mode: "app",
  title: "Home",
  fields: [{ id: "search", label: "Search", type: "search" }],
  playback: { playing: true, time: 30, duration: 120, muted: false },
};
it("treats an unchanged polled status as the same phone state", () => {
  expect(
    samePhoneState(
      { status, error: "" },
      { status: { ...status, fields: [...status.fields] }, error: "" },
    ),
  ).toBe(true);
});
it("publishes meaningful status changes", () => {
  expect(
    samePhoneState(
      { status, error: "" },
      {
        status: {
          ...status,
          playback: { ...status.playback, time: 31 },
        },
        error: "",
      },
    ),
  ).toBe(false);
  expect(
    samePhoneState({ status, error: "" }, { status, error: "Offline" }),
  ).toBe(false);
  expect(samePhoneState({ status }, { status: undefined })).toBe(false);
});
it("publishes now-playing changes", () => {
  const nowPlaying = {
    title: "The Last of Us",
    poster: null,
    type: "tv" as const,
    season: 1,
    episode: 3,
    episodeTitle: "Long, Long Time",
    hasNext: true,
  };
  expect(
    samePhoneState(
      { status: { ...status, nowPlaying }, error: "" },
      { status: { ...status, nowPlaying: { ...nowPlaying } }, error: "" },
    ),
  ).toBe(true);
  expect(
    samePhoneState(
      { status: { ...status, nowPlaying }, error: "" },
      {
        status: { ...status, nowPlaying: { ...nowPlaying, hasNext: false } },
        error: "",
      },
    ),
  ).toBe(false);
  expect(
    samePhoneState(
      { status: { ...status, nowPlaying }, error: "" },
      {
        status: {
          ...status,
          nowPlaying: { ...nowPlaying, episodeTitle: "Kin" },
        },
        error: "",
      },
    ),
  ).toBe(false);
});
it("ignores presence-only phone updates but publishes the phone list", () => {
  const phones = [
    {
      id: "one",
      name: "Living room",
      connected: true,
      lastSeen: 10,
      lastUsed: 5,
    },
    {
      id: "two",
      name: "Kitchen",
      connected: false,
      lastSeen: null,
      lastUsed: 4,
    },
  ];
  const base = { status: { ...status, phones }, error: "" };
  expect(
    samePhoneState(base, {
      status: {
        ...status,
        phones: phones.map((phone) => ({ ...phone, lastSeen: 99 })),
      },
      error: "",
    }),
  ).toBe(true);
  expect(
    samePhoneState(base, {
      status: {
        ...status,
        phones: [{ ...phones[0] }, { ...phones[1], connected: true }],
      },
      error: "",
    }),
  ).toBe(false);
  expect(
    samePhoneState(base, {
      status: { ...status, phones: [phones[0]] },
      error: "",
    }),
  ).toBe(false);
  expect(
    samePhoneState(base, {
      status: {
        ...status,
        phones: [...phones, { ...phones[0], id: "three", name: "Office" }],
      },
      error: "",
    }),
  ).toBe(false);
});
