import { test } from "node:test";
import assert from "node:assert/strict";
import { preparePlaylist, stripImagePrefix } from "./stream.mjs";
test("resolves segment addresses and refuses unsupported HLS", () => {
  const vod = "#EXTM3U\n#EXTINF:10,\nseg.ts\n#EXT-X-ENDLIST";
  assert.match(
    preparePlaylist(vod, "https://example.test/a/list"),
    /https:\/\/example.test\/a\/seg.ts/,
  );
  assert.throws(() =>
    preparePlaylist(
      vod.replace("seg.ts", "http://example.test/seg.ts"),
      "https://example.test/",
    ),
  );
  assert.throws(() =>
    preparePlaylist(
      vod + "\n#EXT-X-KEY:METHOD=AES-128",
      "https://example.test/",
    ),
  );
  assert.throws(() =>
    preparePlaylist(vod.replace("#EXT-X-ENDLIST", ""), "https://example.test/"),
  );
});
test("strips only a validated image prefix and preserves ordinary media", () => {
  const bytes = new Uint8Array(800);
  bytes.set([137, 80, 78, 71]);
  bytes[25] = bytes[213] = bytes[401] = 71;
  assert.equal(stripImagePrefix(bytes.buffer).byteLength, 775);
  bytes[401] = 0;
  assert.throws(() => stripImagePrefix(bytes.buffer));
  const ordinary = new Uint8Array([71, 0, 0]).buffer;
  assert.equal(stripImagePrefix(ordinary), ordinary);
});
