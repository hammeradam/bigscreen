import { decodeDirectStatus } from "../platform/directSchemas";
import { directRequest } from "../platform/directTransport";
import { createLaunchId } from "../platform/directProtocol";
import { directProviderEvent, isDirectHost } from "../platform/runtime";
export async function launchCursorPlayer(
  url: string,
  options: { signal?: AbortSignal; launchId?: string } = {},
): Promise<void> {
  const parsed = new URL(url);
  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    !["vidsrc.buzz", "www.cinezo.st", "vidlink.pro", "www.vidy.st"].includes(
      parsed.host,
    )
  )
    throw new Error("This player address cannot use cursor controls.");
  if (!isDirectHost())
    throw new Error(
      "Provider cursor controls are only available in CineSphere Direct.",
    );
  window.dispatchEvent(new Event(directProviderEvent));
  const launchId = options.launchId ?? createLaunchId();
  const cancel = () =>
    void directRequest(
      "/tv/provider/cancel",
      { launchId },
      { timeoutMs: 2000 },
    ).catch(() => {});
  options.signal?.addEventListener("abort", cancel);
  const status = await directRequest("/tv/status", undefined, {
    signal: options.signal,
    decode: decodeDirectStatus,
  });
  await directRequest(
    "/tv/provider",
    { launchId, url, hostRevision: status.hostRevision ?? 0 },
    { signal: options.signal },
  );
}
