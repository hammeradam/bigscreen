import { phoneLog, requestOperation } from "./diagnostics";
import type { RequestFailure } from "./commands";

export class PhoneRequestError extends Error implements RequestFailure {
  status: number;
  reconnect: boolean;
  constructor(message: string, status: number, reconnect: boolean) {
    super(message);
    this.status = status;
    this.reconnect = reconnect;
  }
}

export async function request(
  path: string,
  body?: unknown,
  bearer = "",
  signal?: AbortSignal,
): Promise<unknown> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  if (signal?.aborted) abort();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(path, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!response.ok) {
      let payload: {
        reconnect?: boolean;
        error?: string;
        message?: string;
      } | null = null;
      try {
        payload = await response.json();
      } catch {}
      if (response.status === 503 && payload?.error === "sleeping")
        throw new PhoneRequestError(
          "The TV app is paused. Open CineSphere on the TV.",
          503,
          false,
        );
      if (response.status === 409 && payload?.error === "no-next")
        throw new PhoneRequestError(
          "No next episode is available.",
          409,
          false,
        );
      if (response.status === 409 && payload?.error === "phone-limit")
        throw new PhoneRequestError(
          payload.message ||
            "This TV remembers the maximum number of phones. Forget one on the TV first.",
          409,
          false,
        );
      if (response.status === 409 && payload?.error === "device")
        throw new PhoneRequestError(
          payload.message || "The TV could not apply that control.",
          409,
          false,
        );
      const reconnect = Boolean(payload && payload.reconnect);
      const message = reconnect
        ? "This phone session is out of date. Scan a new QR code on the TV."
        : response.status === 401 || response.status === 403
          ? "Pairing ended. Scan a new QR code on the TV."
          : response.status === 409
            ? "The TV changed screens. Try again."
            : "Request failed. Check the TV connection.";
      throw new PhoneRequestError(message, response.status, reconnect);
    }
    const result = response.status === 204 ? {} : await response.json();
    if (body !== undefined)
      phoneLog.record("request", "info", {
        operation: requestOperation(path, body),
        status: response.status,
      });
    return result;
  } catch (failure) {
    if (signal?.aborted) throw failure;
    phoneLog.record("request", "error", {
      operation: requestOperation(path, body),
      status: failure instanceof PhoneRequestError ? failure.status : 0,
    });
    if (failure instanceof PhoneRequestError) throw failure;
    throw new PhoneRequestError(
      "Request failed. Check the TV connection.",
      0,
      false,
    );
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}

// Opens the authenticated live stream. A host that predates the endpoint (or a
// test mock) answers with something other than an event stream; the caller then
// falls back to polling. The bearer stays in the request header, never the URL.
export async function openEventStream(
  bearer: string,
  signal: AbortSignal,
): Promise<Response | null> {
  let response: Response;
  try {
    response = await fetch("/api/events", {
      method: "GET",
      headers: {
        Accept: "text/event-stream",
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      },
      signal,
      cache: "no-store",
    });
  } catch (failure) {
    if ((failure as { name?: string })?.name === "AbortError") throw failure;
    throw new PhoneRequestError(
      "Request failed. Check the TV connection.",
      0,
      false,
    );
  }
  if (!response.ok) {
    let payload: { reconnect?: boolean; error?: string } | null = null;
    try {
      payload = await response.json();
    } catch {
      try {
        await response.body?.cancel();
      } catch {}
    }
    if (response.status === 503 && payload?.error === "sleeping")
      throw new PhoneRequestError(
        "The TV app is paused. Open CineSphere on the TV.",
        503,
        false,
      );
    const reconnect = Boolean(payload && payload.reconnect);
    const message = reconnect
      ? "This phone session is out of date. Scan a new QR code on the TV."
      : response.status === 401 || response.status === 403
        ? "Pairing ended. Scan a new QR code on the TV."
        : response.status === 409
          ? "The TV changed screens. Reconnecting…"
          : "Request failed. Check the TV connection.";
    throw new PhoneRequestError(message, response.status, reconnect);
  }
  const type = response.headers.get("content-type") ?? "";
  if (!type.includes("text/event-stream")) {
    try {
      await response.body?.cancel();
    } catch {}
    return null;
  }
  return response;
}

export function loadToken(): string {
  try {
    const stored = localStorage.getItem("cinesphere-session");
    if (stored) return stored;
    const legacy = sessionStorage.getItem("cinesphere-session");
    if (legacy) {
      localStorage.setItem("cinesphere-session", legacy);
      sessionStorage.removeItem("cinesphere-session");
      return legacy;
    }
    return "";
  } catch {
    return "";
  }
}

export function saveToken(value: string) {
  try {
    if (value) localStorage.setItem("cinesphere-session", value);
    else localStorage.removeItem("cinesphere-session");
  } catch {}
  try {
    sessionStorage.removeItem("cinesphere-session");
  } catch {}
}

export type Layout = "buttons" | "touchpad";

export function loadLayout(): Layout {
  try {
    return sessionStorage.getItem("cinesphere-layout") === "touchpad"
      ? "touchpad"
      : "buttons";
  } catch {
    return "buttons";
  }
}

export function saveLayout(value: Layout) {
  try {
    sessionStorage.setItem("cinesphere-layout", value);
  } catch {}
}
