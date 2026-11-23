export class DirectRequestError extends Error {
  readonly status: number;
  readonly reconnect: boolean;
  constructor(message: string, status = 0, reconnect = false) {
    super(message);
    this.name = "DirectRequestError";
    this.status = status;
    this.reconnect = reconnect;
  }
}
export type DirectRequestOptions<T = unknown> = {
  decode?: (value: unknown) => T;
  signal?: AbortSignal;
  timeoutMs?: number;
};
const defaultTimeoutMs = 5000;
export async function directRequest<T = unknown>(
  path: string,
  body?: unknown,
  options: DirectRequestOptions<T> = {},
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? defaultTimeoutMs);
  const abort = () => controller.abort();
  if (options.signal?.aborted) controller.abort();
  else options.signal?.addEventListener("abort", abort);
  try {
    const response = await fetch(path, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        "X-CineSphere-TV": "1",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      let payload: {
        reconnect?: boolean;
        error?: string;
        message?: string;
      } | null = null;
      try {
        payload = await response.json();
      } catch (error) {
        if (controller.signal.aborted) throw error;
        /* A rejected request may not carry a JSON body. */
      }
      const reconnect = Boolean(payload?.reconnect);
      const hostMessage =
        typeof payload?.message === "string" && payload.message
          ? payload.message
          : "";
      const message = reconnect
        ? "The phone session is out of date. Reconnect the phone."
        : response.status === 409 && payload?.error === "phone-limit"
          ? hostMessage ||
            "This TV remembers the maximum number of phones. Forget one first."
          : response.status === 409 && payload?.error === "no-next"
            ? "No next episode is available."
            : response.status === 409
              ? "The TV changed screens. Try again."
              : "Direct connection unavailable. Try again.";
      throw new DirectRequestError(message, response.status, reconnect);
    }
    const raw: unknown =
      response.status === 204 ? undefined : await response.json();
    return options.decode ? options.decode(raw) : (raw as T);
  } catch (error) {
    if (timedOut)
      throw new DirectRequestError(
        "Direct connection timed out. Try again.",
        0,
      );
    throw error;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abort);
  }
}
