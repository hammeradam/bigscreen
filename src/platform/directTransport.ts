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
export type DirectRequestOptions = {
  signal?: AbortSignal;
  timeoutMs?: number;
};
const defaultTimeoutMs = 5000;
export async function directRequest<T>(
  path: string,
  body?: unknown,
  options: DirectRequestOptions = {},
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
      let reconnect = false;
      try {
        const payload = (await response.json()) as { reconnect?: boolean };
        reconnect = Boolean(payload.reconnect);
      } catch {
        /* A rejected request may not carry a JSON body. */
      }
      throw new DirectRequestError(
        reconnect
          ? "The phone session is out of date. Reconnect the phone."
          : response.status === 409
            ? "The TV changed screens. Try again."
            : "Direct connection unavailable. Try again.",
        response.status,
        reconnect,
      );
    }
    return response.status === 204 ? (undefined as T) : response.json();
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
