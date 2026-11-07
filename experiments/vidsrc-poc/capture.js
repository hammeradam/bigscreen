// Paste into DevTools Console on the playing vidsrc.buzz embed page.
// Downloads ephemeral playlist data; do not share it or commit it.
(async () => {
  if (location.origin !== "https://vidsrc.buzz")
    throw new Error("Run this on the playing VidSrc.buzz embed page");
  const urls = [
    ...new Set(
      performance.getEntriesByType("resource").map((entry) => entry.name),
    ),
  ]
    .filter((address) => {
      const url = new URL(address);
      return url.origin === location.origin && url.pathname === "/_stream";
    })
    .reverse();
  for (const address of urls) {
    const response = await fetch(address, {
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) continue;
    const playlist = await response.text();
    if (!playlist.includes("#EXTINF:") || playlist.length > 2000000) continue;
    const blob = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify({
            title: document.title,
            base: response.url,
            playlist,
          }),
        ],
        { type: "application/json" },
      ),
    );
    const link = document.createElement("a");
    link.href = blob;
    link.download = "vidsrc-capture.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(blob), 10000);
    console.log(
      "Playlist downloaded. Open it with the standalone PoC; URLs may expire.",
    );
    return;
  }
  throw new Error(
    "No media playlist found. Start playback first. This server may be unsupported.",
  );
})();
