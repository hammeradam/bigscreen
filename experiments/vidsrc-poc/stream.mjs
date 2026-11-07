// Experimental support for plain, unencrypted MPEG-TS VOD playlists only.
export function preparePlaylist(text, base) {
  if (!text.trimStart().startsWith("#EXTM3U"))
    throw new Error("Response is not HLS");
  if (!text.includes("#EXTINF:")) throw new Error("Expected a media playlist");
  if (!text.includes("#EXT-X-ENDLIST"))
    throw new Error("Live playlists are outside this PoC");
  if (/#EXT-X-(KEY|MAP|BYTERANGE|MEDIA):/.test(text))
    throw new Error(
      "Encrypted, fragmented MP4, byte-range or external-track playlists are outside this PoC",
    );
  return text
    .split(/\r?\n/)
    .map((line) => {
      const value = line.trim();
      if (!value || value.startsWith("#")) return line;
      const url = new URL(value, base);
      if (url.protocol !== "https:" || url.username || url.password)
        throw new Error("Only HTTPS media addresses are supported");
      return url.href;
    })
    .join("\n");
}

export function stripImagePrefix(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] !== 137 || bytes[1] !== 80 || bytes[2] !== 78 || bytes[3] !== 71)
    return buffer;
  for (let offset = 8; offset < Math.min(bytes.length - 376, 65536); offset++) {
    if (
      bytes[offset] === 71 &&
      bytes[offset + 188] === 71 &&
      bytes[offset + 376] === 71
    )
      return buffer.slice(offset);
  }
  throw new Error("Image-prefixed segment has no validated MPEG-TS boundary");
}
