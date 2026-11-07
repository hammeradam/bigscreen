import { describe, expect, it } from "vitest";
import { defaults, type Source } from "../src/types";
import { catalog } from "./fixtures/catalog";
import { createPlaybackController } from "../src/features/playback/store";
import { toPlayableTarget } from "../src/features/playback/session";
const movie = { ...catalog[0], type: "movie" as const };
const target = toPlayableTarget(movie);
const defer = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};
function harness(source: (key: string) => Promise<Source | undefined>) {
  const errors: string[] = [];
  const controller = createPlaybackController({
    source,
    preferences: () => ({ ...defaults, playbackSetupComplete: true }),
    restart: () => false,
    report: (message) => errors.push(message),
  });
  return { controller, errors };
}
describe("playback ownership", () => {
  it("ignores a source read after cancellation", async () => {
    const read = defer<Source | undefined>();
    const { controller } = harness(() => read.promise);
    const pending = controller.requestPlay(target, "native");
    controller.cancelPending();
    read.resolve(undefined);
    await pending;
    expect(controller.store.state.kind).toBe("idle");
  });
  it("keeps the newer title when reads finish out of order", async () => {
    const first = defer<Source | undefined>();
    const second = defer<Source | undefined>();
    const { controller } = harness((key) =>
      key === `movie:${movie.id}` ? first.promise : second.promise,
    );
    const old = controller.requestPlay(target, "native");
    const newer = controller.requestPlay(
      toPlayableTarget({ ...movie, id: movie.id + 1 }),
      "native",
    );
    second.resolve(undefined);
    await newer;
    first.resolve(undefined);
    await old;
    const state = controller.store.state;
    expect(state.kind).toBe("source-edit");
    if (state.kind === "source-edit")
      expect(state.target.media.id).toBe(movie.id + 1);
  });
  it("does not report an abandoned read failure over a newer player", async () => {
    const read = defer<Source | undefined>();
    const { controller, errors } = harness(() => read.promise);
    const pending = controller.requestPlay(target, "native");
    await controller.requestPlay(target, "cinezo");
    read.reject(new Error("disk failed"));
    await pending;
    expect(controller.store.state.kind).toBe("web");
    expect(errors).toEqual([]);
    expect("source" in controller.store.state).toBe(false);
  });
  it("does not launch after setup is cancelled during persistence", async () => {
    const saved = defer<boolean>();
    const controller = createPlaybackController({
      source: async () => undefined,
      preferences: () => ({ ...defaults, playbackSetupComplete: false }),
      restart: () => false,
      report: () => {},
    });
    await controller.requestPlay(target, "native");
    expect(controller.store.state.kind).toBe("setup");
    const pending = controller.completeSetup("cinezo", () => saved.promise);
    controller.cancelPending();
    saved.resolve(true);
    await pending;
    expect(controller.store.state.kind).toBe("idle");
  });
  it("allows a replacement setup while an abandoned save is still pending", async () => {
    const saved = defer<boolean>();
    const controller = createPlaybackController({
      source: async () => undefined,
      preferences: () => ({ ...defaults, playbackSetupComplete: false }),
      restart: () => false,
      report: () => {},
    });
    await controller.requestPlay(target, "native");
    const old = controller.completeSetup("native", () => saved.promise);
    controller.cancelPending();
    await controller.requestPlay(
      toPlayableTarget({ ...movie, id: movie.id + 1 }),
      "cinezo",
    );
    await controller.completeSetup("cinezo", async () => true);
    const newer = controller.store.state;
    saved.resolve(true);
    await old;
    expect(newer.kind).toBe("web");
    expect(controller.store.state).toBe(newer);
  });
  it("requires an episode for a TV target", () => {
    expect(() => toPlayableTarget({ ...movie, type: "tv" })).toThrow(
      "Choose an episode",
    );
  });

  it("drops a source read when navigation advances without a playback cancel", async () => {
    const read = defer<Source | undefined>();
    let navigation = 0;
    const controller = createPlaybackController({
      source: () => read.promise,
      preferences: () => ({ ...defaults, playbackSetupComplete: true }),
      restart: () => false,
      report: () => {},
      navigationGeneration: () => navigation,
    });
    const pending = controller.requestPlay(target, "native");
    navigation++;
    read.resolve({
      key: `movie:${movie.id}`,
      url: "https://media.test/movie.mp4",
    });
    await pending;
    expect(controller.store.state.kind).toBe("idle");
  });
});

it("asks before resuming a real native timestamp and honors both choices", async () => {
  const source = {
    key: `movie:${movie.id}`,
    url: "https://example.com/movie.mp4",
  };
  const controller = createPlaybackController({
    source: async () => source,
    preferences: () => ({ ...defaults, playbackSetupComplete: true }),
    restart: () => false,
    position: () => 125,
    report: () => {},
  });
  await controller.requestPlay(target, "native");
  expect(controller.store.state).toMatchObject({
    kind: "resume",
    position: 125,
  });
  controller.chooseResume(false);
  expect(controller.store.state).toMatchObject({
    kind: "native",
    restart: false,
  });
  await controller.requestPlay(target, "native");
  controller.chooseResume(true);
  expect(controller.store.state).toMatchObject({
    kind: "native",
    restart: true,
  });
  await controller.requestPlay(target, "native", false, false);
  expect(controller.store.state).toMatchObject({
    kind: "native",
    restart: false,
  });
});

it("asks before resuming observed VidSrc progress and carries the start-over choice", async () => {
  const controller = createPlaybackController({
    source: async () => undefined,
    preferences: () => ({ ...defaults, playbackSetupComplete: true }),
    restart: () => false,
    position: () => 125,
    report: () => {},
  });
  await controller.requestPlay(target, "vidsrc");
  expect(controller.store.state).toMatchObject({
    kind: "web-resume",
    position: 125,
  });
  controller.chooseResume(true);
  expect(controller.store.state).toMatchObject({
    kind: "web",
    provider: "vidsrc",
    restart: true,
  });
  await controller.requestPlay(target, "vidsrc", false, false);
  expect(controller.store.state).toMatchObject({
    kind: "web",
    provider: "vidsrc",
    restart: false,
  });
});
