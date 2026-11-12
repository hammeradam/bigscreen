import { describe, expect, it } from "vitest";
import {
  prepareStreamPlaylist,
  streamErrorMessage,
  stripStreamPrefix,
  prepareStreamVariants,
  createStreamSource,
} from "../src/lib/streamHandoff";
describe("stream handoff", () => {
  const vod = "#EXTM3U\n#EXTINF:10,\nsegment.ts\n#EXT-X-ENDLIST";
  const rendition = {
    playlist: vod,
    base: "https://vidsrc.buzz/_stream?id=720",
    width: 1280,
    height: 720,
    bandwidth: 2500000,
    codecs: "avc1.64001f,mp4a.40.2",
  };
  it("preserves validated renditions and refuses unsafe or oversized bundles", () => {
    expect(prepareStreamVariants([rendition])[0].playlist).toContain(
      "https://vidsrc.buzz/segment.ts",
    );
    for (const value of [
      {},
      Array(9).fill(rendition),
      [{ ...rendition, height: 0 }],
      [{ ...rendition, bandwidth: NaN }],
      [{ ...rendition, base: "https://attacker.example/_stream?id=hd" }],
      [{ ...rendition, videoRange: "PQ\n#EXT-X-KEY:evil" }],
      Array(3).fill({
        ...rendition,
        playlist: vod + "\n#" + "x".repeat(700000),
      }),
      [{ ...rendition, codecs: "avc1\n#EXT-X-KEY:evil" }],
      [
        {
          ...rendition,
          playlist: vod.replace("segment.ts", "https://127.0.0.1/x"),
        },
      ],
    ])
      expect(() => prepareStreamVariants(value)).toThrow();
    expect(prepareStreamVariants(undefined)).toEqual([]);
  });
  it("builds an adaptive master from captured playlists and releases every blob", async () => {
    const source = createStreamSource(
      vod,
      prepareStreamVariants([
        { ...rendition, width: 640, height: 360, bandwidth: 600000 },
        { ...rendition, videoRange: "PQ" },
      ]),
    );
    const master = await (await fetch(source.url)).text();
    expect(master).toContain("RESOLUTION=1280x720");
    expect(master).toContain("BANDWIDTH=600000");
    expect(master).toContain("VIDEO-RANGE=PQ");
    const children = master
      .split("\n")
      .filter((line) => line.startsWith("blob:"));
    expect(children).toHaveLength(2);
    expect(await (await fetch(children[1])).text()).toContain("#EXT-X-ENDLIST");
    source.release();
    for (const url of [source.url, ...children])
      await expect(fetch(url)).rejects.toThrow();
  });
  it("resolves media URLs and rejects unsupported or unsafe manifests", () => {
    expect(
      prepareStreamPlaylist(vod, "https://vidsrc.buzz/_stream?id=1"),
    ).toContain("https://vidsrc.buzz/segment.ts");
    for (const text of [
      vod.replace("segment.ts", "http://localhost/x"),
      vod + "\n#EXT-X-KEY:METHOD=AES-128",
      vod.replace("#EXT-X-ENDLIST", ""),
      vod.replace("segment.ts", "https://127.0.0.1/x"),
    ])
      expect(() =>
        prepareStreamPlaylist(text, "https://vidsrc.buzz/_stream?id=1"),
      ).toThrow();
  });
  it("names the failing HLS stage without exposing stream addresses", () => {
    expect(streamErrorMessage("manifestLoadError", 403)).toBe(
      "The stream playlist could not be loaded (manifestLoadError, HTTP 403). Open VidSrc to continue.",
    );
    expect(streamErrorMessage("fragLoadError", 404)).toBe(
      "A video segment could not be loaded (fragLoadError, HTTP 404). Open VidSrc to continue.",
    );
    expect(streamErrorMessage("bufferAppendError")).toBe(
      "This stream's video format could not be played (bufferAppendError). Open VidSrc to continue.",
    );
    expect(streamErrorMessage("manifestLoadTimeOut")).toBe(
      "The stream timed out (manifestLoadTimeOut). Retry or open VidSrc.",
    );
    expect(streamErrorMessage("fragLoadError", 0)).not.toContain("HTTP");
    expect(streamErrorMessage("unexpectedError")).toBe(
      "Direct stream playback failed (unexpectedError). Retry or open VidSrc.",
    );
  });
  it("preserves ordinary bytes and validates wrapped TS boundaries", () => {
    const raw = new Uint8Array([71, 0, 0]).buffer;
    expect(stripStreamPrefix(raw)).toBe(raw);
    const wrapped = new Uint8Array(800);
    wrapped.set([137, 80, 78, 71]);
    wrapped[25] = wrapped[213] = wrapped[401] = 71;
    expect(stripStreamPrefix(wrapped.buffer).byteLength).toBe(775);
    wrapped[401] = 0;
    expect(() => stripStreamPrefix(wrapped.buffer)).toThrow();
  });
});

import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

function scriptSource(name: string) {
  const source = readFileSync(
    "native/CineSphere.Direct/Host/StreamCapture.cs",
    "utf8",
  );
  const marker = `public const string ${name} = @"`;
  const start = source.indexOf(marker);
  if (start < 0) throw new Error(`missing ${name}`);
  const from = start + marker.length;
  const end = source.indexOf('";', from);
  if (end < 0) throw new Error(`unterminated ${name}`);
  return source.slice(from, end).replace(/""/g, '"');
}

it("the injected capture script transfers only supported observed playlists", async () => {
  const script = scriptSource("Script");
  for (const encrypted of [false, true]) {
    const messages: string[] = [];
    const window = {
      cinesphereDirect: {
        postMessage: (value: string) => messages.push(value),
      },
    };
    runInNewContext(`${script}(7)`, {
      window,
      URL,
      AbortController,
      setTimeout,
      clearTimeout,
      location: { origin: "https://vidsrc.buzz" },
      performance: {
        getEntriesByType: () => [
          { name: "https://vidsrc.buzz/_stream?id=observed" },
        ],
      },
      fetch: async () => ({
        ok: true,
        url: "https://vidsrc.buzz/_stream?id=observed",
        text: async () =>
          "#EXTM3U\n#EXTINF:10,\nhttps://cdn.example.com/1.ts\n#EXT-X-ENDLIST" +
          (encrypted ? "\n#EXT-X-KEY:METHOD=AES-128" : ""),
      }),
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(messages).toHaveLength(encrypted ? 0 : 1);
    if (!encrypted)
      expect(JSON.parse(messages[0])).toMatchObject({
        kind: "stream-capture",
        generation: 7,
      });
  }
});
