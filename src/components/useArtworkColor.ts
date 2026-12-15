import { useEffect, useState, type CSSProperties } from "react";
import { image } from "../lib/tmdb";
import { artworkColor } from "../lib/artworkColor";

const colors = new Map<string, string>();

export function useArtworkColor(path?: string | null): CSSProperties {
  const [sample, setSample] = useState<{ path: string; color: string }>();
  useEffect(() => {
    if (!path || colors.has(path)) return;
    let active = true;
    const artwork = new Image();
    artwork.crossOrigin = "anonymous";
    artwork.onload = () => {
      if (!active) return;
      try {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 16;
        const context = canvas.getContext("2d");
        if (!context) return;
        context.drawImage(artwork, 0, 0, 16, 16);
        const color = artworkColor(context.getImageData(0, 0, 16, 16).data);
        if (!color) return;
        if (colors.size >= 40) colors.delete(colors.keys().next().value!);
        colors.set(path, color);
        setSample({ path, color });
      } catch {
        // Unavailable canvas access leaves the normal neutral theme in place.
      }
    };
    artwork.src = image(path, "w300")!;
    return () => {
      active = false;
      artwork.onload = null;
      artwork.src = "";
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
