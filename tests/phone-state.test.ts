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
