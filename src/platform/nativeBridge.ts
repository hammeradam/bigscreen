import { isDirectHost } from "./runtime";

// The rooted bridge exists only in the packaged TV WebView. Everywhere else
// this is a no-op so the app can also run in a browser preview.
export function postNativeMessage(value: unknown): void {
  if (!isDirectHost()) return;
  try {
    const bridge = (
      window as unknown as {
        cinesphereDirect?: { postMessage?: (message: string) => void };
      }
    ).cinesphereDirect;
    bridge?.postMessage?.(
      typeof value === "string" ? value : JSON.stringify(value),
    );
  } catch {}
}
