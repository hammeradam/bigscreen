import { expect } from "@playwright/test";
import type { Page, Route } from "@playwright/test";
import { readFileSync } from "node:fs";
import { test } from "./fixtures";

function scriptSource(name: string) {
  const source = readFileSync(
    "native/CineSphere.Direct/Host/StreamCapture.cs",
    "utf8",
  );
  const marker = `public const string ${name === "CoverScript" ? "CoverScriptTemplate" : name} = @"`;
  const start = source.indexOf(marker);
  if (start < 0) throw new Error(`missing ${name}`);
  const from = start + marker.length;
  const end = source.indexOf('";', from);
  if (end < 0) throw new Error(`unterminated ${name}`);
  const script = source.slice(from, end).replace(/""/g, '"');
  if (name !== "CoverScript") return script;
  const data = readFileSync(
    "native/CineSphere.Direct/Host/LoadingShapeData.cs",
    "utf8",
  );
  const json = data.split('Json = @"')[1]!.split('";')[0]!.replace(/""/g, '"');
  return script.replace("__MATERIAL_LOADING_DATA__", json);
}

const last = <T>(items: T[]) => items[items.length - 1];

type Captured = {
  kind: string;
  label?: string;
  text?: string;
  playlist?: string;
  variants?: { width: number; height: number; playlist: string }[];
};

async function serveQualityProvider(page: Page) {
  await page.route("https://vidsrc.buzz/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/quality")
      return route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><video></video><button id="bSet">Servers</button><div id="mSet"><div id="tabs"><button>Servers</button><button>Quality</button></div><div id="tabbody"></div></div><script>
window.cinesphereDirect={messages:[],postMessage:function(m){this.messages.push(JSON.parse(m));}};
var entries=[];
performance.getEntriesByType=function(){return entries.slice();};
function select(name){document.body.dataset.server=name;if(name==='unavailable')return;entries.push({name:'https://vidsrc.buzz/_stream?id='+name+'-master'},{name:'https://vidsrc.buzz/_stream?id='+name+'-480'});}
['low','high','encrypted','unavailable'].forEach(function(name){var b=document.createElement('button');b.className='srv';b.textContent=name;b.onclick=function(){select(name);};document.querySelector('#tabbody').appendChild(b);});
// A prior server can leave resource entries behind before capture starts.
select('high');select('low');
</script>`,
      });
    if (url.pathname === "/_stream") {
      const id = url.searchParams.get("id") ?? "";
      const server = id.split("-")[0];
      const heights =
        server === "high"
          ? [480, 720, 1080]
          : server === "encrypted"
            ? [2160]
            : [480];
      const body = id.endsWith("master")
        ? "#EXTM3U\n" +
          heights
            .map(
              (h) =>
                `#EXT-X-STREAM-INF:BANDWIDTH=${h * 3000},RESOLUTION=${h * 2}x${h},CODECS="avc1.640028,mp4a.40.2"\n/_stream?id=${server}-${h}`,
            )
            .join("\n")
        : "#EXTM3U\n#EXTINF:10,\nhttps://cdn.example.com/" +
          id +
          ".ts\n#EXT-X-ENDLIST" +
          (server === "encrypted" ? "\n#EXT-X-KEY:METHOD=AES-128" : "");
      return route.fulfill({
        contentType: "application/vnd.apple.mpegurl",
        body,
      });
    }
    return route.abort();
  });
}

test("capture compares servers, retains the best server's adaptive ladder and survives unavailable sources", async ({
  page,
}) => {
  await serveQualityProvider(page);
  await evaluateCapture(page, "/quality");
  await expect
    .poll(async () => last(await captured(page))?.kind, { timeout: 20000 })
    .toBe("stream-capture");
  const message = last(await captured(page));
  expect(message?.playlist).toContain("high-1080.ts");
  expect(message?.variants?.map((v) => v.height)).toEqual([480, 720, 1080]);
  await expect(page.locator("body")).toHaveAttribute("data-server", "high");
  expect(
    (await captured(page)).filter((m) => m.kind === "stream-capture"),
  ).toHaveLength(1);
});

test("superseding a capture while probing cannot hand off or restore the old server", async ({
  page,
}) => {
  await serveQualityProvider(page);
  await evaluateCapture(page, "/quality");
  await expect(page.locator("body")).toHaveAttribute(
    "data-server",
    "unavailable",
  );
  await page.evaluate(() => {
    const scope = window as unknown as {
      __cinesphereCapture: { busy: boolean; generation: number };
      oldCapture: { busy: boolean };
    };
    scope.oldCapture = scope.__cinesphereCapture;
    scope.__cinesphereCapture = { generation: 8, busy: false };
  });
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { oldCapture: { busy: boolean } }).oldCapture
            .busy,
      ),
    )
    .toBe(false);
  expect(await captured(page)).toHaveLength(0);
  await expect(page.locator("body")).toHaveAttribute(
    "data-server",
    "unavailable",
  );
});

function providerHtml(menu: string) {
  return `<!doctype html><html><head><meta charset="utf-8"></head><body>
<video></video>
<div id="mSubs">${menu}</div>
<script>
  window.cinesphereDirect = { messages: [], postMessage: function (m) { this.messages.push(JSON.parse(m)); } };
  document.querySelectorAll('#mSubs button').forEach(function (b) {
    if (b.textContent === 'Off') return;
    b.addEventListener('click', function () {
      var t = document.createElement('track');
      t.setAttribute('src', 'api.php?a=sub&lang=' + encodeURIComponent(b.textContent));
      document.querySelector('video').appendChild(t);
    });
  });
  performance.getEntriesByType = function () { return [{ name: 'https://vidsrc.buzz/_stream?id=media' }]; };
</script>
</body></html>`;
}

// The live provider renders #mSubs only when its Subtitles button is clicked
// and briefly shows a "Loading..." row while its subtitle list resolves.
function lazyProviderHtml() {
  return `<!doctype html><html><head><meta charset="utf-8"></head><body>
<video></video>
<button id="bSubs">Subtitles</button>
<div id="mSubs"></div>
<script>
  window.cinesphereDirect = { messages: [], postMessage: function (m) { this.messages.push(JSON.parse(m)); } };
  var built = false;
  document.getElementById('bSubs').addEventListener('click', function () {
    var menu = document.getElementById('mSubs');
    menu.classList.add('on');
    if (built) return;
    built = true;
    menu.innerHTML = '<button>Loading...</button>';
    setTimeout(function () {
      menu.innerHTML = '<button><span class="n1">Off</span></button>' +
        '<button><span class="n1">English</span></button>' +
        '<button><span class="n1">Português (BR)</span></button>';
      Array.prototype.forEach.call(menu.querySelectorAll('button'), function (b) {
        var label = b.querySelector('.n1').textContent;
        if (label === 'Off') return;
        b.addEventListener('click', function () {
          var t = document.createElement('track');
          t.setAttribute('src', 'api.php?a=sub&lang=' + encodeURIComponent(label));
          document.querySelector('video').appendChild(t);
        });
      });
    }, 200);
  });
  performance.getEntriesByType = function () { return [{ name: 'https://vidsrc.buzz/_stream?id=media' }]; };
</script>
</body></html>`;
}

const menu =
  "<button>Off</button><button>English</button><button>Português (BR)</button>";

const vtt = (text: string) =>
  `WEBVTT\n\n00:00:00.000 --> 00:00:02.000\n${text}\n\n`;

async function serveProvider(
  page: Page,
  menuHtml: string,
  subtitle: (route: Route, language: string) => Promise<unknown> | unknown,
) {
  await page.route("https://vidsrc.buzz/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/fake") {
      return route.fulfill({
        contentType: "text/html",
        body: providerHtml(menuHtml),
      });
    }
    if (url.pathname === "/_stream") {
      return route.fulfill({
        contentType: "application/vnd.apple.mpegurl",
        body: "#EXTM3U\n#EXTINF:10,\nhttps://cdn.example.com/1.ts\n#EXT-X-ENDLIST",
      });
    }
    if (url.pathname === "/api.php") {
      return subtitle(route, url.searchParams.get("lang") ?? "");
    }
    return route.abort();
  });
}

async function evaluateCapture(page: Page, path = "/fake") {
  await page.goto(`https://vidsrc.buzz${path}`);
  await page.evaluate((script) => {
    (0, eval)(script + "(7)");
  }, scriptSource("Script"));
}

async function captured(page: Page): Promise<Captured[]> {
  return page.evaluate(
    () =>
      (window as unknown as { cinesphereDirect: { messages: Captured[] } })
        .cinesphereDirect.messages,
  );
}

test("the capture script posts each subtitle before the playlist", async ({
  page,
}) => {
  await serveProvider(page, menu, (route, language) =>
    route.fulfill({ contentType: "text/vtt", body: vtt(language) }),
  );
  await evaluateCapture(page);
  await expect
    .poll(async () => last(await captured(page))?.kind, { timeout: 15000 })
    .toBe("stream-capture");
  const messages = await captured(page);
  const subtitles = messages.filter((m) => m.kind === "stream-subtitle");
  expect(subtitles.map((m) => m.label).sort()).toEqual(
    ["English", "Português (BR)"].sort(),
  );
  for (const subtitle of subtitles) expect(subtitle.text).toContain("WEBVTT");
  expect(last(messages)?.playlist).toContain("#EXT-X-ENDLIST");
  await expect(page.locator("video track")).toHaveCount(0);
});

test("a lazily built subtitle menu is opened before capture", async ({
  page,
}) => {
  await page.route("https://vidsrc.buzz/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/lazy")
      return route.fulfill({
        contentType: "text/html",
        body: lazyProviderHtml(),
      });
    if (url.pathname === "/_stream")
      return route.fulfill({
        contentType: "application/vnd.apple.mpegurl",
        body: "#EXTM3U\n#EXTINF:10,\nhttps://cdn.example.com/1.ts\n#EXT-X-ENDLIST",
      });
    if (url.pathname === "/api.php")
      return route.fulfill({
        contentType: "text/vtt",
        body: vtt(url.searchParams.get("lang") ?? ""),
      });
    return route.abort();
  });
  await evaluateCapture(page, "/lazy");
  await expect
    .poll(async () => last(await captured(page))?.kind, { timeout: 15000 })
    .toBe("stream-capture");
  const subtitles = (await captured(page)).filter(
    (message) => message.kind === "stream-subtitle",
  );
  expect(subtitles.map((message) => message.label).sort()).toEqual(
    ["English", "Português (BR)"].sort(),
  );
});

test("a page without a subtitle menu still hands off its playlist", async ({
  page,
}) => {
  await serveProvider(page, "", (route, language) =>
    route.fulfill({ contentType: "text/vtt", body: vtt(language) }),
  );
  await evaluateCapture(page);
  await expect
    .poll(async () => last(await captured(page))?.kind, { timeout: 15000 })
    .toBe("stream-capture");
  expect(
    (await captured(page)).filter((m) => m.kind === "stream-subtitle"),
  ).toHaveLength(0);
});

test("a failed subtitle fetch still hands off the others", async ({ page }) => {
  await serveProvider(page, menu, (route, language) =>
    language === "English"
      ? route.fulfill({ status: 404 })
      : route.fulfill({ contentType: "text/vtt", body: vtt(language) }),
  );
  await evaluateCapture(page);
  await expect
    .poll(async () => last(await captured(page))?.kind, { timeout: 15000 })
    .toBe("stream-capture");
  const subtitles = (await captured(page)).filter(
    (m) => m.kind === "stream-subtitle",
  );
  expect(subtitles.map((m) => m.label)).toEqual(["Português (BR)"]);
});

test("a hanging subtitle fetch cannot block the handoff", async ({ page }) => {
  await page.clock.install();
  const translated = page.waitForResponse(
    (response) =>
      new URL(response.url()).searchParams.get("lang") === "Português (BR)",
  );
  await serveProvider(page, menu, (route, language) =>
    language === "English"
      ? new Promise(() => undefined)
      : route.fulfill({ contentType: "text/vtt", body: vtt(language) }),
  );
  await evaluateCapture(page);
  await page.clock.runFor(500);
  await (await translated).finished();
  await page.clock.fastForward(12000);
  await expect
    .poll(async () => last(await captured(page))?.kind, { timeout: 15000 })
    .toBe("stream-capture");
  const subtitles = (await captured(page)).filter(
    (m) => m.kind === "stream-subtitle",
  );
  expect(subtitles.map((m) => m.label)).toEqual(["Português (BR)"]);
});

test("the cover morphs while hiding and muting the provider until removed", async ({
  page,
}) => {
  await page.route("https://vidsrc.buzz/cover", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><html><body><video></video></body></html>",
    }),
  );
  await page.goto("https://vidsrc.buzz/cover");
  const cover = scriptSource("CoverScript");
  await page.evaluate((script) => (0, eval)(script + "(95000)"), cover);
  await expect(page.locator("#cinesphere-stream-cover")).toBeVisible();
  const path = page.locator("#cinesphere-stream-cover path");
  await expect(path).toHaveAttribute("fill", "white");
  await expect(path).toHaveAttribute("stroke", "none");
  const initialPath = await path.getAttribute("d");
  await expect.poll(() => path.getAttribute("d")).not.toBe(initialPath);
  await page.evaluate((script) => (0, eval)(script + "(94000)"), cover);
  await expect(page.locator("#cinesphere-stream-cover svg")).toHaveCount(1);

  expect(
    await page.locator("video").evaluate((v: HTMLVideoElement) => v.muted),
  ).toBe(true);
  await page.evaluate((script) => (0, eval)(script + "(-1)"), cover);
  await expect(page.locator("#cinesphere-stream-cover")).toHaveCount(0);
  expect(
    await page.locator("video").evaluate((v: HTMLVideoElement) => v.muted),
  ).toBe(false);
});

test("the provider cover keeps a static shape with reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("https://vidsrc.buzz/cover", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<body><video></video></body>",
    }),
  );
  await page.goto("https://vidsrc.buzz/cover");
  await page.evaluate(
    (script) => (0, eval)(script + "(95000)"),
    scriptSource("CoverScript"),
  );
  const path = page.locator("#cinesphere-stream-cover path");
  const initialPath = await path.getAttribute("d");
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await expect(path).toHaveAttribute("d", initialPath!);
});

test("loading artwork stays behind the loader, changes with the title and fails cleanly", async ({
  page,
}) => {
  await page.route("https://vidsrc.buzz/art-cover", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<body></body>",
    }),
  );
  await page.route("https://image.tmdb.org/t/p/**", (route) =>
    route.request().url().endsWith("missing.jpg")
      ? route.abort()
      : route.fulfill({
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><rect width="1600" height="900" fill="white"/></svg>',
        }),
  );
  await page.goto("https://vidsrc.buzz/art-cover");
  const script = scriptSource("CoverScript");
  const show = (url: string | null) =>
    page.evaluate(
      ({ script, url }) =>
        (0, eval)(script + "(95000," + JSON.stringify(url) + ")"),
      { script, url },
    );
  await show("https://image.tmdb.org/t/p/w1280/first.jpg");
  const cover = page.locator("#cinesphere-stream-cover");
  await expect(cover.locator("img")).toHaveCSS("opacity", "0.6");
  await expect(cover.locator("img")).toHaveCSS("object-fit", "cover");
  await expect(cover.locator("svg")).toBeVisible();
  await expect(cover.locator("div")).toHaveCSS(
    "background-image",
    /linear-gradient/,
  );
  await show("https://image.tmdb.org/t/p/w1280/second.jpg");
  await expect(cover.locator("img")).toHaveCount(1);
  await expect(cover.locator("img")).toHaveAttribute("src", /second.jpg$/);
  await expect(cover.locator("svg")).toHaveCount(1);
  await show("https://image.tmdb.org/t/p/w1280/missing.jpg");
  await expect(cover.locator("img")).toHaveCount(0);
  await expect(cover).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await expect(cover.locator("svg")).toBeVisible();
  await show("https://untrusted.example/image.jpg");
  await expect(cover.locator("img")).toHaveCount(0);
  await show(null);
  await expect(cover.locator("svg")).toBeVisible();
});
