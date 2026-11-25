import type { StreamVariant } from "../types";

export function prepareStreamVariants(value: unknown): StreamVariant[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 8)
    throw new Error("Invalid stream quality bundle.");
  let total = 0;
  return value.map((item: StreamVariant) => {
    if (
      !item ||
      typeof item.playlist !== "string" ||
      typeof item.base !== "string" ||
      !Number.isSafeInteger(item.width) ||
      item.width < 1 ||
      item.width > 8192 ||
      !Number.isSafeInteger(item.height) ||
      item.height < 1 ||
      item.height > 8192 ||
      !Number.isSafeInteger(item.bandwidth) ||
      item.bandwidth < 1 ||
      item.bandwidth > 100000000 ||
      typeof item.codecs !== "string" ||
      !/^[a-zA-Z0-9., -]{1,120}$/.test(item.codecs) ||
      (item.videoRange !== undefined &&
        !["SDR", "PQ", "HLG"].includes(item.videoRange)) ||
      (total += item.playlist.length) > 2000000
    )
      throw new Error("Invalid stream quality bundle.");
    const base = new URL(item.base);
    if (
      base.origin !== "https://vidsrc.buzz" ||
      base.pathname !== "/_stream" ||
      base.username ||
      base.password
    )
      throw new Error("Invalid stream quality address.");
    return {
      ...item,
      playlist: prepareStreamPlaylist(item.playlist, item.base),
    };
  });
}

export function createStreamSource(
  playlist: string,
  variants: StreamVariant[] = [],
) {
  const urls: string[] = [];
  const blob = (text: string) => {
    const url = URL.createObjectURL(
      new Blob([text], { type: "application/vnd.apple.mpegurl" }),
    );
    urls.push(url);
    return url;
  };
  try {
    const master = variants.length
      ? "#EXTM3U\n" +
        variants
          .map(
            (variant) =>
              `#EXT-X-STREAM-INF:BANDWIDTH=${variant.bandwidth},RESOLUTION=${variant.width}x${variant.height},CODECS="${variant.codecs}"${variant.videoRange ? `,VIDEO-RANGE=${variant.videoRange}` : ""}\n${blob(variant.playlist)}`,
          )
          .join("\n")
      : playlist;
    return {
      url: blob(master),
      release: () => urls.forEach((url) => URL.revokeObjectURL(url)),
    };
  } catch (error) {
    urls.forEach((url) => URL.revokeObjectURL(url));
    throw error;
  }
}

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
  if (/#EXT-X-(KEY|MAP|BYTERANGE|MEDIA|STREAM-INF):/.test(text))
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

/** Accept only the native host's opaque session route, never an upstream URL. */
export function prepareDashStream(value: unknown): {
  url: string;
  codecs: string[];
} {
  const dash = value as { url?: unknown; codecs?: unknown };
  if (
    !dash ||
    typeof dash.url !== "string" ||
    !/^http:\/\/127\.0\.0\.1:9376\/tv\/stream\/[a-f0-9]{32,64}\/manifest\.mpd$/.test(
      dash.url,
    ) ||
    !Array.isArray(dash.codecs) ||
    dash.codecs.length < 1 ||
    dash.codecs.length > 32 ||
    !dash.codecs.every(
      (codec: unknown) =>
        typeof codec === "string" &&
        /^(avc[13]|hev1|hvc1|av01|vp09)\.[a-zA-Z0-9.]{1,100}$/.test(codec),
    )
  )
    throw new Error("Invalid DASH handoff.");
  return { url: dash.url, codecs: [...dash.codecs] };
}

/** Accept only the current native Vidy registration, never a media URL. */
export function prepareVidyHlsStream(value: unknown): { url: string } {
  const hls = value as { url?: unknown };
  if (
    !hls ||
    typeof hls.url !== "string" ||
    !/^http:\/\/127\.0\.0\.1:9376\/tv\/vidy\/[a-f0-9]{32}\/manifest\.m3u8$/.test(
      hls.url,
    )
  )
    throw new Error("Invalid Vidy HLS handoff.");
  return { url: hls.url };
}

/** Metadata dimensions or an advancing audio clock do not prove picture. */
export function hasStreamPicture(video: {
  videoWidth: number;
  webkitDecodedFrameCount?: number;
  getVideoPlaybackQuality?: () => {
    totalVideoFrames: number;
    droppedVideoFrames: number;
  };
}): boolean {
  if (!(video.videoWidth > 0)) return false;
  try {
    const quality = video.getVideoPlaybackQuality?.();
    if (
      quality &&
      Number.isFinite(quality.totalVideoFrames) &&
      Number.isFinite(quality.droppedVideoFrames) &&
      quality.droppedVideoFrames >= 0 &&
      quality.totalVideoFrames > quality.droppedVideoFrames
    )
      return true;
  } catch {
    /* Some WebViews expose a counter method that throws. */
  }
  return (
    Number.isFinite(video.webkitDecodedFrameCount) &&
    (video.webkitDecodedFrameCount ?? 0) > 0
  );
}

export function vidyStreamErrorMessage(type: string, status?: number): string {
  if (type === "networkError") {
    const http =
      Number.isInteger(status) && status! >= 100 && status! <= 599
        ? ` (HTTP ${status})`
        : "";
    return `Vidy stream request failed${http}. Retry or open Vidy.`;
  }
  if (type === "mediaError")
    return "Vidy could not process the stream's audio or video. Retry or open Vidy.";
  return "This stream could not be played. Retry or open Vidy.";
}
