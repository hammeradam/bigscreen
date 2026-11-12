import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

function captureScript() {
  const source = readFileSync(
    "native/CineSphere.Direct/Host/VidLinkCapture.cs",
    "utf8",
  );
  const marker = 'public const string Script = @"';
  const start = source.indexOf(marker) + marker.length;
  return source.slice(start, source.indexOf('";', start)).replace(/""/g, '"');
}
const base = "https://surge.flooderrr.store/sacdn/dash/sample/index_web.mpd";
const mpd =
  '<MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static" mediaPresentationDuration="PT30S"><Period><AdaptationSet mimeType="video/mp4"><Representation id="0" codecs="hev1.1.6.L90.90" width="1150" height="480" bandwidth="350000"><SegmentTemplate initialization="init-stream$RepresentationID$.m4s" media="chunk-stream$RepresentationID$-$Number%05d$.m4s" timescale="1"><SegmentTimeline><S t="0" d="10" r="2"/></SegmentTimeline></SegmentTemplate></Representation></AdaptationSet></Period></MPD>';

test("VidLink capture transfers the observed MPD and converts SRT before handoff", async ({
  page,
}) => {
  await page.route("https://vidlink.pro/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<video></video><track kind="subtitles" label="English"><script>window.messages=[];window.cinesphereDirect={postMessage:m=>messages.push(JSON.parse(m))}</script>',
    }),
  );
  await page.route("https://vidlink.pro/api/b/movie/observed", (route) =>
    route.fulfill({
      json: {
        stream: {
          captions: [
            {
              language: "English",
              url: "https://cacdn.hakunaymatata.com/subtitle/test.srt",
              type: "srt",
            },
          ],
        },
      },
    }),
  );
  await page.route(base, (route) =>
    route.fulfill({
      contentType: "application/dash+xml",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: mpd,
    }),
  );
  await page.route("https://cacdn.hakunaymatata.com/**", (route) =>
    route.fulfill({
      headers: { "Access-Control-Allow-Origin": "*" },
      body: "1\r\n00:00:01,000 --> 00:00:03,000\r\nHello from SRT\r\n",
    }),
  );
  await page.goto("https://vidlink.pro/movie/693134");
  await page.evaluate((base) => {
    performance.getEntriesByType = () =>
      [
        { name: "https://vidlink.pro/api/b/movie/observed" },
        { name: base },
      ] as PerformanceEntry[];
  }, base);
  const script = captureScript();
  await page.evaluate((script) => Function("return " + script)()(7), script);
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as { messages: { kind: string }[] }).messages.map(
          (m) => m.kind,
        ),
      ),
    )
    .toEqual(["stream-subtitle", "dash-capture"]);
  const messages = await page.evaluate(
    () =>
      (window as unknown as { messages: Record<string, unknown>[] }).messages,
  );
  expect(messages[0]).toEqual({
    kind: "stream-subtitle",
    generation: 7,
    label: "English",
    text: "WEBVTT\n\n1\n00:00:01.000 --> 00:00:03.000\nHello from SRT\n",
  });
  expect(messages[1]).toMatchObject({
    kind: "dash-capture",
    generation: 7,
    base,
    manifest: mpd,
  });
  await page.evaluate((script) => Function("return " + script)()(7), script);
  expect(
    await page.evaluate(
      () => (window as unknown as { messages: unknown[] }).messages.length,
    ),
  ).toBe(2);
});

test("VidLink capture ignores unobserved hosts and does not hand off malformed data", async ({
  page,
}) => {
  await page.route("https://vidlink.pro/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<script>window.messages=[];window.cinesphereDirect={postMessage:m=>messages.push(JSON.parse(m))}</script>",
    }),
  );
  await page.goto("https://vidlink.pro/movie/1");
  await page.evaluate(() => {
    performance.getEntriesByType = () =>
      [{ name: "https://127.0.0.1/private.mpd" }] as PerformanceEntry[];
  });
  await page.evaluate(
    (script) => Function("return " + script)()(3),
    captureScript(),
  );
  expect(
    await page.evaluate(
      () => (window as unknown as { messages: unknown[] }).messages,
    ),
  ).toEqual([]);
  await page.route(base, (route) =>
    route.fulfill({
      contentType: "text/html",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: "<html>Unavailable</html>",
    }),
  );
  await page.evaluate((base) => {
    performance.getEntriesByType = () => [{ name: base }] as PerformanceEntry[];
  }, base);
  await page.evaluate(
    (script) => Function("return " + script)()(3),
    captureScript(),
  );
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { __cinesphereVidlink?: { busy: boolean } })
            .__cinesphereVidlink?.busy,
      ),
    )
    .toBe(false);
  expect(
    await page.evaluate(
      () => (window as unknown as { messages: unknown[] }).messages,
    ),
  ).toEqual([]);
});
