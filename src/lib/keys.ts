export const backKeyCodes = [10009, 461, 413] as const;
export const navigationKeyCodes = [13, 37, 38, 39, 40] as const;
type KeyLike = { key?: string; keyCode?: number };
export function isBackKey(event: KeyLike) {
  return (
    event.key === "Escape" ||
    (backKeyCodes as readonly number[]).includes(event.keyCode ?? 0)
  );
}
export function isArrowKey(key?: string) {
  return key?.startsWith("Arrow") ?? false;
}
export function isNavigationKey(event: KeyLike) {
  return (
    isBackKey(event) ||
    event.key === "Enter" ||
    isArrowKey(event.key) ||
    (navigationKeyCodes as readonly number[]).includes(event.keyCode ?? 0)
  );
}
export function isTextEntry(element: { tagName?: string } | null) {
  return element?.tagName === "INPUT" || element?.tagName === "TEXTAREA";
}
