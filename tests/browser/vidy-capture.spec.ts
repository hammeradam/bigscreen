import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
function script() {
  const s = readFileSync(
    "native/CineSphere.Direct/Host/VidyCapture.cs",
    "utf8",
  );
  const marker = 'public const string Script = @"';
  const start = s.indexOf(marker) + marker.length;
  return s.slice(start, s.indexOf('";', start)).replace(/""/g, '"');
}
const base = "https://moon.goldenkite.top/vd/sample/index.m3u8";
const manifest =
  '#EXTM3U\n#EXT-X-MAP:URI="init.mp4"\n#EXTINF:6,\nseg-1.m4s\n#EXT-X-ENDLIST\n';
// Emulate source selection for capture-protocol tests; decoding is proven by
// the separate live production capture/relay probe, not these DOM properties.
function playerFixture(body: string) {
  return `<video></video><button onclick="selectQuality(1080)">1080p</button><button onclick="selectQuality(2160)">2160p</button>${body}<script>
 window.currentSource='blob:initial';window.height=1080;window.entries=[{name:'${base}',startTime:1}];
 const v=document.querySelector('video');Object.defineProperties(v,{currentSrc:{get:()=>currentSource},readyState:{get:()=>4},videoWidth:{get:()=>1920},videoHeight:{get:()=>height}});
 window.selectQuality=n=>{height=n;currentSource='blob:quality-'+n+'-'+Math.random();entries.push({name:'${base}',startTime:performance.now()})};
 performance.getEntriesByType=()=>entries;window.messages=[];window.cinesphereDirect={postMessage:m=>messages.push(JSON.parse(m))};
 </script>`;
}

test("Vidy captures a fresh selected source with generation and subtitles", async ({
  page,
}) => {
  await page.route("https://www.vidy.st/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: playerFixture(
        '<track kind="subtitles" label="Hungarian" src="https://moon.goldenkite.top/vd/sample/subs/hun.vtt">',
      ),
    }),
  );
  await page.route("https://moon.goldenkite.top/**", (r) =>
    r.fulfill({
      headers: { "Access-Control-Allow-Origin": "*" },
      body: r.request().url().includes(".vtt")
        ? "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nSzia\n"
        : manifest,
    }),
  );
  await page.goto("https://www.vidy.st/movie/693134");
  await page.evaluate((s) => Function("return " + s)()(9), script());
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as { messages: { kind: string }[] }).messages.map(
          (x) => x.kind,
        ),
      ),
    )
    .toEqual(["stream-subtitle", "vidy-hls-capture"]);
  const messages = await page.evaluate(
    () => (window as unknown as { messages: unknown[] }).messages,
  );
  expect(messages[0]).toMatchObject({ generation: 9, label: "Hungarian" });
  expect(messages[1]).toMatchObject({ generation: 9, base, manifest });
  await page.evaluate((s) => Function("return " + s)()(9), script());
  expect(
    await page.evaluate(
      () => (window as unknown as { messages: unknown[] }).messages.length,
    ),
  ).toBe(2);
});
test("Vidy refuses unsupported media and unobserved hosts", async ({
  page,
}) => {
  await page.route("https://www.vidy.st/**", (r) =>
    r.fulfill({
      body: "<script>window.messages=[];window.cinesphereDirect={postMessage:m=>messages.push(JSON.parse(m))}</script>",
    }),
  );
  await page.goto("https://www.vidy.st/movie/1");
  await page.evaluate(() => {
    performance.getEntriesByType = () =>
      [{ name: "https://127.0.0.1/private.m3u8" }] as PerformanceEntry[];
  });
  await page.evaluate((s) => Function("return " + s)()(1), script());
  expect(
    await page.evaluate(
      () => (window as unknown as { messages: unknown[] }).messages,
    ),
  ).toEqual([]);
});

test("slow subtitle responses cannot be assigned to the next language", async ({
  page,
}) => {
  await page.route("https://www.vidy.st/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: playerFixture(
        `<button onclick="setTimeout(()=>entries.push({name:'https://moon.goldenkite.top/vd/sample/subs/hun.vtt'}),300)">hun</button><button onclick="setTimeout(()=>entries.push({name:'https://moon.goldenkite.top/vd/sample/subs/eng.vtt'}),300)">eng</button>`,
      ),
    }),
  );
  await page.route("https://moon.goldenkite.top/**", (r) =>
    r.fulfill({
      headers: { "Access-Control-Allow-Origin": "*" },
      body: r.request().url().includes(".vtt")
        ? "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n" +
          (r.request().url().includes("hun.vtt") ? "Szia" : "Hello") +
          "\n"
        : manifest,
    }),
  );
  await page.goto("https://www.vidy.st/movie/1");
  await page.evaluate((s) => Function("return " + s)()(4), script());
  await expect
    .poll(() =>
      page.evaluate(() =>
        (
          window as unknown as {
            messages: { kind: string; label: string; text: string }[];
          }
        ).messages
          .filter((m) => m.kind === "stream-subtitle")
          .map((m) => ({ label: m.label, text: m.text })),
      ),
    )
    .toEqual([
      { label: "hun", text: "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nSzia\n" },
      {
        label: "eng",
        text: "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nHello\n",
      },
    ]);
});

test("a new loading video cannot capture a playlist from old resource history", async ({
  page,
}) => {
  await page.route("https://www.vidy.st/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: `<video></video><button onclick="currentSource='blob:changed-quality'">2160p</button><button>1080p</button><script>window.currentSource='blob:new-source';Object.defineProperties(document.querySelector('video'),{currentSrc:{get:()=>currentSource},readyState:{get:()=>4},videoWidth:{get:()=>1920},videoHeight:{get:()=>1080}});window.messages=[];window.cinesphereDirect={postMessage:m=>messages.push(JSON.parse(m))};performance.getEntriesByType=()=>[{name:'${base}',startTime:1}]</script>`,
    }),
  );
  await page.route(base, (r) =>
    r.fulfill({
      headers: { "Access-Control-Allow-Origin": "*" },
      body: manifest,
    }),
  );
  await page.goto("https://www.vidy.st/movie/1");
  await page.evaluate((s) => Function("return " + s)()(8), script());
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (window as unknown as { __cinesphereVidy: { busy: boolean } })
              .__cinesphereVidy.busy,
        ),
      { timeout: 15000 },
    )
    .toBe(false);
  expect(
    await page.evaluate(
      () => (window as unknown as { messages: unknown[] }).messages,
    ),
  ).toEqual([]);
});

test("abandoned capture emits no subtitles into the native cache", async ({
  page,
}) => {
  await page.route("https://www.vidy.st/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: playerFixture(
        '<track kind="subtitles" label="Hungarian" src="https://moon.goldenkite.top/vd/sample/subs/hun.vtt"><track kind="subtitles" label="English" src="https://moon.goldenkite.top/vd/sample/subs/eng.vtt">',
      ),
    }),
  );
  await page.route("https://moon.goldenkite.top/**", async (r) => {
    if (r.request().url().includes("eng.vtt"))
      await page.evaluate(() => {
        (window as unknown as { currentSource: string }).currentSource =
          "blob:replacement";
      });
    await r.fulfill({
      headers: { "Access-Control-Allow-Origin": "*" },
      body: r.request().url().includes(".vtt") ? "WEBVTT\n" : manifest,
    });
  });
  await page.goto("https://www.vidy.st/movie/1");
  await page.evaluate((s) => Function("return " + s)()(8), script());
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { __cinesphereVidy: { busy: boolean } })
            .__cinesphereVidy.busy,
      ),
    )
    .toBe(false);
  expect(
    await page.evaluate(
      () => (window as unknown as { messages: unknown[] }).messages,
    ),
  ).toEqual([]);
});
