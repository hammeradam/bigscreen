export function prepareStreamPlaylist(text: string, base: string): string {
  if (
    text.length > 1_000_000 ||
    !text.trimStart().startsWith("#EXTM3U") ||
    !text.includes("#EXTINF:") ||
    !text.includes("#EXT-X-ENDLIST")
  )
    throw new Error(
      "Only bounded HLS video-on-demand playlists can be handed over.",
    );
  if (/#EXT-X-(KEY|MAP|BYTERANGE|MEDIA):/.test(text))
    throw new Error("This stream requires provider playback.");
  return text
    .split(/\r?\n/)
    .map((line) => {
      const value = line.trim();
      if (!value || value.startsWith("#")) return line;
      const url = new URL(value, base);
      // Provider-controlled playlists must never address local services.
      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        url.port ||
        !url.hostname.includes(".") ||
        /^[\d.]+$/.test(url.hostname) ||
        url.hostname.includes(":") ||
        /\.(localhost|local|internal|test|invalid)$/.test(url.hostname)
      )
        throw new Error("Unsupported stream address.");
      return url.href;
    })
    .join("\n");
}
export function streamErrorMessage(details: string, status?: number): string {
  const http = status && status > 0 ? `, HTTP ${status}` : "";
  const code = `${details}${http}`;
  if (details.includes("TimeOut"))
    return `The stream timed out (${code}). Retry or open VidSrc.`;
  if (details.startsWith("manifest") || details.startsWith("level"))
    return `The stream playlist could not be loaded (${code}). Open VidSrc to continue.`;
  if (details.startsWith("frag") || details.startsWith("key"))
    return `A video segment could not be loaded (${code}). Open VidSrc to continue.`;
  if (details.startsWith("buffer"))
    return `This stream's video format could not be played (${code}). Open VidSrc to continue.`;
  return `Direct stream playback failed (${code}). Retry or open VidSrc.`;
}
export function stripStreamPrefix(buffer: ArrayBuffer): ArrayBuffer {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] !== 137 || bytes[1] !== 80 || bytes[2] !== 78 || bytes[3] !== 71)
    return buffer;
  for (let offset = 8; offset < Math.min(bytes.length - 376, 65536); offset++)
    if (
      bytes[offset] === 71 &&
      bytes[offset + 188] === 71 &&
      bytes[offset + 376] === 71
    )
      return buffer.slice(offset);
  throw new Error("Unsupported image-prefixed video segment.");
}
