import { CatalogError, announceFailure } from "../lib/catalogRecovery";
const base = "https://api.themoviedb.org/3";
export async function catalogRequest<T>(
  connection: { token: string; language: string; owner?: object },
  path: string,
  decode: (value: unknown) => T,
  params: Record<string, string> = {},
  signal?: AbortSignal,
): Promise<T> {
  if (!connection.token.trim())
    throw new Error("Connect your TMDB account to browse the catalog.");
  if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
  const query = new URLSearchParams({
    language: connection.language,
    ...params,
  });
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  if (signal?.aborted) controller.abort();
  const timer = window.setTimeout(abort, 15000);
  try {
    const response = await fetch(`${base}${path}?${query}`, {
      headers: {
        Authorization: `Bearer ${connection.token.trim()}`,
        Accept: "application/json",
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      const kind =
        response.status === 401 || response.status === 403
          ? "credentials"
          : response.status === 429
            ? "rate-limit"
            : "service";
      throw new CatalogError(
        kind,
        kind === "credentials"
          ? "TMDB did not accept this read access token. Update it in Settings."
          : kind === "rate-limit"
            ? "TMDB is receiving too many requests. Wait a moment, then try again."
            : "TMDB is temporarily unavailable. Please try again shortly.",
      );
    }
    let result: T;
    try {
      const raw: unknown = await response.json();
      result = decode(raw);
    } catch (error) {
      if (controller.signal.aborted) throw error;
      throw new CatalogError(
        "service",
        "TMDB returned unreadable catalog information. Please try again.",
      );
    }
    if (connection.owner)
      window.dispatchEvent(
        new CustomEvent("catalog-success", {
          detail: { client: connection.owner, path },
        }),
      );
    return result;
  } catch (error) {
    if (signal?.aborted) throw error;
    const failure =
      error instanceof CatalogError
        ? error
        : new CatalogError(
            "network",
            "Couldn’t reach TMDB. Check your internet connection and try again.",
          );
    failure.path = path;
    if (connection.owner) announceFailure(failure, connection.owner);
    throw failure;
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}
