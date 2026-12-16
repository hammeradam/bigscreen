const loaded = new Set<string>();
const failed = new Set<string>();
const pending = new Map<string, HTMLImageElement>();

export function isTitleLogoReady(src?: string) {
  return !!src && loaded.has(src);
}
export function isTitleLogoFailed(src?: string) {
  return !!src && failed.has(src);
}
export function markTitleLogoReady(src: string) {
  pending.delete(src);
  loaded.add(src);
  failed.delete(src);
}
export function markTitleLogoFailed(src: string) {
  pending.delete(src);
  failed.add(src);
  loaded.delete(src);
}
export function preloadTitleLogo(src?: string) {
  if (!src || loaded.has(src) || failed.has(src) || pending.has(src)) return;
  const artwork = new Image();
  pending.set(src, artwork);
  artwork.onload = () => markTitleLogoReady(src);
  artwork.onerror = () => markTitleLogoFailed(src);
  artwork.src = src;
}
