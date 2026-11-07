import type jsQRType from "jsqr";

// A phone photo is much larger than the decoder needs. Two passes keep the
// common case fast while still giving a small or distant code a second chance.
const PASSES = [2000, 1000];

export async function readQrCode(file: Blob): Promise<string | null> {
  // The decoder is the largest part of the phone bundle and most sessions
  // never scan, so load it only when the camera input produces a file.
  const { default: jsQR } = await import("jsqr");
  const image = await loadImage(file);
  const longest = Math.max(image.naturalWidth, image.naturalHeight);
  if (longest === 0) return null;
  const tried = new Set<number>();
  for (const pass of PASSES) {
    const edge = Math.min(longest, pass);
    if (tried.has(edge)) continue;
    tried.add(edge);
    const code = decode(jsQR, image, edge / longest);
    if (code) return code;
  }
  return null;
}

function decode(
  jsQR: typeof jsQRType,
  image: HTMLImageElement,
  scale: number,
): string | null {
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("canvas unavailable");
  context.drawImage(image, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height);
  return (
    jsQR(pixels.data, width, height, { inversionAttempts: "attemptBoth" })
      ?.data ?? null
  );
}

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image could not be read"));
    };
    image.src = url;
  });
}
