import { expect } from "@playwright/test";
import type { Page, Route } from "@playwright/test";
import { readFileSync } from "node:fs";
import { test } from "./fixtures";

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

const last = <T>(items: T[]) => items[items.length - 1];

type Captured = {
  kind: string;
  label?: string;
  text?: string;
  playlist?: string;
};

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
  await serveProvider(page, menu, (route, language) =>
    language === "English"
      ? new Promise(() => undefined)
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

test("the cover hides and mutes the provider until it is removed", async ({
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
  expect(
    await page.locator("video").evaluate((v: HTMLVideoElement) => v.muted),
  ).toBe(true);
  await page.evaluate((script) => (0, eval)(script + "(-1)"), cover);
  await expect(page.locator("#cinesphere-stream-cover")).toHaveCount(0);
  expect(
    await page.locator("video").evaluate((v: HTMLVideoElement) => v.muted),
  ).toBe(false);
});
