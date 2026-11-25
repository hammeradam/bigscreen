const unreadableVerification =
  "TMDB returned an unreadable verification response. Please try again shortly.";
/** Validate credentials directly: cached metadata must never validate a token. */
export async function validateToken(
  value: string,
  signal?: AbortSignal,
): Promise<void> {
  const token = value.trim();
  if (!token) throw new Error("Enter your TMDB API Read Access Token.");
  if (/^[a-f0-9]{32}$/i.test(token))
    throw new Error(
      "This looks like a v3 API key. Copy the longer API Read Access Token from the same TMDB settings page.",
    );
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel, { once: true });
  if (signal?.aborted) controller.abort();
  const timer = window.setTimeout(cancel, 15000);
  try {
    const response = await fetch(
      "https://api.themoviedb.org/3/authentication",
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
        signal: controller.signal,
        cache: "no-store",
      },
    );
    if (response.status === 401 || response.status === 403)
      throw new Error(
        "Token not accepted. Copy the full API Read Access Token from TMDB and try again.",
      );
    if (!response.ok)
      throw new Error(
        "TMDB couldn’t verify the connection. Please try again shortly.",
      );
    const verification: unknown = await response.json();
    if (
      !verification ||
      typeof verification !== "object" ||
      !("success" in verification) ||
      typeof verification.success !== "boolean"
    )
      throw new Error(unreadableVerification);
    if (!verification.success)
      throw new Error(
        "TMDB couldn’t verify this token. Check the token and try again.",
      );
  } catch (error) {
    if (error instanceof TypeError || controller.signal.aborted)
      throw new Error(
        "Couldn’t reach TMDB. Check your internet connection and try again.",
      );
    if (error instanceof SyntaxError) throw new Error(unreadableVerification);
    throw error;
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}
