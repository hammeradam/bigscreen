import { expect, it } from "vitest";
import { createExternalPlaybackIntent } from "../src/app/externalPlaybackIntent";
import type { Media, Episode } from "../src/types";
const media = { id: 10, type: "tv", title: "Series" } as Media;
const episode = { season: 1, number: 2, title: "Two" } as Episode;
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
function fixture() {
  const details = deferred<Media>();
  const season = deferred<Episode[]>();
  let navigation = 0,
    playback: object = {},
    context: object = {};
  const events: string[] = [];
  const owner = createExternalPlaybackIntent({
    details: () => details.promise,
    episodes: () => season.promise,
    navigationGeneration: () => navigation,
    playbackState: () => playback,
    context: () => context,
    open: () => {
      events.push("open");
    },
    play: async (_media, value) => {
      events.push(`play:${value?.number}`);
    },
    report: (message) => {
      events.push(message);
    },
  });
  return {
    owner,
    details,
    season,
    events,
    navigate: () => navigation++,
    play: () => {
      playback = {};
    },
    changeContext: () => {
      context = {};
    },
  };
}
const command = {
  id: 1,
  type: "cast",
  action: "play",
  titleType: "tv",
  titleId: 10,
  season: 1,
  episode: 2,
} as const;
it.each(["navigate", "play", "changeContext"] as const)(
  "ignores delayed details after %s",
  async (action) => {
    const f = fixture();
    const pending = f.owner.resolve(command);
    f[action]();
    f.details.resolve(media);
    f.season.resolve([episode]);
    await pending;
    expect(f.events).toEqual([]);
  },
);
it("ignores a delayed season after navigation", async () => {
  const f = fixture();
  const pending = f.owner.resolve(command);
  f.details.resolve(media);
  await Promise.resolve();
  f.navigate();
  f.season.resolve([episode]);
  await pending;
  expect(f.events).toEqual([]);
});
it("does not report an obsolete failed return or call its recovery", async () => {
  const f = fixture();
  const pending = f.owner.resolve(command, {
    onError: () => f.events.push("recover"),
  });
  f.owner.cancel();
  f.details.reject(Error("old failure"));
  await pending;
  expect(f.events).toEqual([]);
});
it("a newer intent replaces a pending cast", async () => {
  const f = fixture();
  const old = f.owner.resolve(command);
  const latest = f.owner.resolve({ ...command, action: "open" });
  f.details.resolve(media);
  f.season.resolve([episode]);
  await Promise.all([old, latest]);
  expect(f.events).toEqual(["open"]);
});
it("plays the requested episode once when still current", async () => {
  const f = fixture();
  const pending = f.owner.resolve(command);
  f.details.resolve(media);
  f.season.resolve([episode]);
  await pending;
  expect(f.events).toEqual(["play:2"]);
});
it("reports a current missing episode with its resolved media for recovery", async () => {
  const f = fixture();
  let recovered: Media | undefined;
  const pending = f.owner.resolve(command, {
    onError: (_message, value) => {
      recovered = value;
    },
  });
  f.details.resolve(media);
  f.season.resolve([]);
  await pending;
  expect(recovered).toBe(media);
  expect(f.events).toEqual(["That episode is not available."]);
});
