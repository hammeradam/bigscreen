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

for (const cdn of ["moon.goldenkite.top", "new-vidy-cdn.example"]) {
  test(`Vidy captures a fresh selected source and subtitles on ${cdn}`, async ({
    page,
  }) => {
    const observedBase = `https://${cdn}/vd/sample/index.m3u8`;
    await page.route("https://www.vidy.st/**", (r) =>
      r.fulfill({
        contentType: "text/html",
        body: playerFixture(
          `<track kind="subtitles" label="Hungarian" src="https://${cdn}/vd/sample/subs/hun.vtt">`,
        )
          .split(base)
          .join(observedBase),
      }),
    );
    await page.route(`https://${cdn}/**`, (r) =>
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
    expect(messages[1]).toMatchObject({
      generation: 9,
      base: observedBase,
      manifest,
    });
    await page.evaluate((s) => Function("return " + s)()(9), script());
    expect(
      await page.evaluate(
        () => (window as unknown as { messages: unknown[] }).messages.length,
      ),
    ).toBe(2);
  });
}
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
  ).toEqual([
    {
      kind: "vidy-capture-diagnostic",
      generation: 1,
      errorCode: "capture-quality",
    },
  ]);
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
  await page.clock.install();
  await page.evaluate((s) => Function("return " + s)()(8), script());
  await page.clock.fastForward(12000);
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
  ).toEqual([
    {
      kind: "vidy-capture-diagnostic",
      generation: 8,
      errorCode: "capture-source",
    },
  ]);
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
  ).toEqual([
    {
      kind: "vidy-capture-diagnostic",
      generation: 8,
      errorCode: "capture-source",
    },
  ]);
});

for (const stale of [false, true]) {
  for (const preloaded of [false, true]) {
    test(`TS master ${stale ? "after SPA navigation" : "in initial document"}: captures a ${preloaded ? "preloaded" : "fresh"} TS master with highest rendition and default separate audio without replacing the video source`, async ({
      page,
    }) => {
      const root = "https://media.example/fine/current.m3u8";
      const audio =
        "#EXTM3U\n#EXT-X-VERSION:3\n#EXTINF:10,\naudio.ts\n#EXT-X-ENDLIST\n";
      const video = audio.replace("audio.ts", "video.ts");
      await page.route("https://www.vidy.st/**", (r) =>
        r.fulfill({
          contentType: "text/html",
          body: `<video></video><script>
  window.messages=[];window.cinesphereDirect={postMessage:m=>messages.push(JSON.parse(m))};
  Object.defineProperties(document.querySelector('video'),{currentSrc:{get:()=> 'blob:unchanged'},readyState:{get:()=>4},videoWidth:{get:()=>1296},videoHeight:{get:()=>648}});
  window.entries=[];const realEntries=performance.getEntriesByType.bind(performance);performance.getEntriesByType=type=>type==='resource'?entries:realEntries(type);
  </script>`,
        }),
      );
      await page.route("https://media.example/**", (r) =>
        r.fulfill({
          headers: { "Access-Control-Allow-Origin": "*" },
          body:
            r.request().url() === root
              ? '#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="English",DEFAULT=YES,LANGUAGE="en",URI="audio"\n#EXT-X-STREAM-INF:BANDWIDTH=700000,RESOLUTION=1280x648,AUDIO="a"\nhigh\n#EXT-X-STREAM-INF:BANDWIDTH=300000,RESOLUTION=640x324,AUDIO="a"\nlow\n'
              : r.request().url().endsWith("/audio")
                ? audio
                : video,
        }),
      );
      await page.goto("https://www.vidy.st/tv/153312/1/1");
      if (stale)
        await page.evaluate(() =>
          history.replaceState({}, "", "/tv/153312/1/2"),
        );
      if (preloaded)
        await page.evaluate((root) => {
          (window as unknown as { entries: unknown[] }).entries.push({
            name: root,
            startTime: performance.now(),
          });
        }, root);
      await page.evaluate((s) => Function("return " + s)()(3), script());
      if (!preloaded)
        await page.evaluate((root) => {
          (window as unknown as { entries: unknown[] }).entries.push({
            name: root,
            startTime: performance.now(),
          });
        }, root);
      await page.evaluate((s) => Function("return " + s)()(3), script());
      if (stale && preloaded) {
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
          await page.evaluate(() =>
            (
              window as unknown as { messages: { kind: string }[] }
            ).messages.filter((m) => m.kind === "vidy-hls-capture"),
          ),
        ).toEqual([]);
        return;
      }
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              (
                window as unknown as { messages: { kind: string }[] }
              ).messages.filter((m) => m.kind === "vidy-hls-capture").length,
          ),
        )
        .toBe(1);
      const capture = await page.evaluate(() =>
        (
          window as unknown as { messages: Record<string, unknown>[] }
        ).messages.find((m) => m.kind === "vidy-hls-capture"),
      );
      expect(capture).toMatchObject({
        base: root,
        playlists: [
          { base: "https://media.example/fine/high", manifest: video },
          { base: "https://media.example/fine/audio", manifest: audio },
        ],
      });
      expect(capture?.manifest).not.toContain("\nlow\n");
    });
  }
}

test("reports a bounded capture reason without leaking provider errors", async ({
  page,
}) => {
  await page.route("https://www.vidy.st/**", (r) =>
    r.fulfill({
      body: "<script>window.messages=[];window.cinesphereDirect={postMessage:m=>messages.push(JSON.parse(m))}</script>",
    }),
  );
  await page.goto("https://www.vidy.st/movie/1");
  await page.evaluate((s) => Function("return " + s)()(7), script());
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { messages: unknown[] }).messages,
      ),
    )
    .toEqual([
      {
        kind: "vidy-capture-diagnostic",
        generation: 7,
        errorCode: "capture-quality",
      },
    ]);
  await page.evaluate((s) => Function("return " + s)()(7), script());
  expect(
    await page.evaluate(
      () => (window as unknown as { messages: unknown[] }).messages.length,
    ),
  ).toBe(1);
});

test("master capture survives its own m3u8 child requests and preserves redirected child bases", async ({
  page,
}) => {
  const root = "https://media.example/fine/master.m3u8";
  await page.route("https://www.vidy.st/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: `<video></video><script>window.messages=[];window.cinesphereDirect={postMessage:m=>messages.push(JSON.parse(m))};Object.defineProperties(document.querySelector('video'),{currentSrc:{get:()=> 'blob:current'},readyState:{get:()=>4},videoWidth:{get:()=>1296},videoHeight:{get:()=>648}});</script>`,
    }),
  );
  await page.route("https://media.example/**", (r) => {
    const path = new URL(r.request().url()).pathname;
    const headers = {
      "Access-Control-Allow-Origin": "*",
      "Timing-Allow-Origin": "*",
    };
    if (path === "/fine/master.m3u8")
      return r.fulfill({
        headers,
        body: '#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="English",DEFAULT=YES,URI="audio.m3u8"\n#EXT-X-STREAM-INF:BANDWIDTH=700000,RESOLUTION=1280x648,AUDIO="a"\nhigh.m3u8\n',
      });
    return r.fulfill({
      headers,
      body: "#EXTM3U\n#EXTINF:10,\nsegment.ts\n#EXT-X-ENDLIST\n",
    });
  });
  // Keep real Resource Timing entries for child fetches, while modelling
  // fetch's final response URL after a redirect without a public test server.
  await page.addInitScript(() => {
    const fetch = window.fetch;
    window.fetch = async (input, init) => {
      const response = await fetch(input, init);
      if (!String(input).endsWith("master.m3u8"))
        Object.defineProperty(response, "url", {
          value: String(input).replace("/fine/", "/fine/redirected/"),
        });
      return response;
    };
  });
  await page.goto("https://www.vidy.st/tv/153312/1/1");
  await page.evaluate((s) => Function("return " + s)()(1), script());
  await page.evaluate(async (root) => {
    await (await fetch(root)).text();
  }, root);
  await page.evaluate((s) => Function("return " + s)()(1), script());
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { messages: unknown[] }).messages,
      ),
    )
    .toContainEqual(expect.objectContaining({ kind: "vidy-hls-capture" }));
  const capture = await page.evaluate(() =>
    (
      window as unknown as { messages: Record<string, unknown>[] }
    ).messages.find((m) => m.kind === "vidy-hls-capture"),
  );
  expect(capture?.manifest).toContain(
    'URI="https://media.example/fine/redirected/audio.m3u8"',
  );
  expect(capture?.manifest).toContain(
    "\nhttps://media.example/fine/redirected/high.m3u8\n",
  );
});
