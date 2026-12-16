import { useEffect, useState, type CSSProperties } from "react";
import { image } from "../lib/tmdb";
import { artworkColor } from "../lib/artworkColor";

const colors = new Map<string, string>();
const pending = new Map<string, Promise<string | undefined>>();

export function prefetchArtworkColor(
  path?: string | null,
): Promise<string | undefined> {
  if (!path) return Promise.resolve(undefined);
  if (colors.has(path)) return Promise.resolve(colors.get(path));
  const existing = pending.get(path);
  if (existing) return existing;
  const result = new Promise<string | undefined>((resolve) => {
    const artwork = new Image();
    artwork.crossOrigin = "anonymous";
    artwork.onerror = () => resolve(undefined);
    artwork.onload = () => {
      let color: string | undefined;
      try {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 16;
        const context = canvas.getContext("2d");
        if (context) {
          context.drawImage(artwork, 0, 0, 16, 16);
          color = artworkColor(context.getImageData(0, 0, 16, 16).data);
          if (color) {
            if (colors.size >= 40) colors.delete(colors.keys().next().value!);
            colors.set(path, color);
          }
        }
      } catch {
        // Unavailable canvas access leaves the normal neutral theme in place.
      }
      resolve(color);
    };
    artwork.src = image(path, "w300")!;
  }).finally(() => pending.delete(path));
  pending.set(path, result);
  return result;
}

export function useArtworkColor(path?: string | null): CSSProperties {
  const [sample, setSample] = useState<{ path: string; color: string }>();
  useEffect(() => {
    if (!path || colors.has(path)) return;
    let active = true;
    void prefetchArtworkColor(path).then((color) => {
      if (active && color) setSample({ path, color });
    });
    return () => {
      active = false;
    };
  }, [path]);
  const color =
    path && (colors.get(path) || (sample?.path === path && sample.color));
  return color
    ? ({
        "--artwork-rgb": color,
        "--surface-canvas": `rgb(${color})`,
      } as CSSProperties)
    : {};
}
