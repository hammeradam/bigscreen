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
): Promise<any> {
  const controller = new AbortController();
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
      let payload: { reconnect?: boolean } | null = null;
      try {
        payload = await response.json();
      } catch {}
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
    return response.status === 204 ? {} : await response.json();
  } catch (failure) {
    if (failure instanceof PhoneRequestError) throw failure;
    throw new PhoneRequestError(
      "Request failed. Check the TV connection.",
      0,
      false,
    );
  } finally {
    clearTimeout(timeout);
  }
}

export function loadToken(): string {
  try {
    return sessionStorage.getItem("cinesphere-session") || "";
  } catch {
    return "";
  }
}

export function saveToken(value: string) {
  try {
    if (value) sessionStorage.setItem("cinesphere-session", value);
    else sessionStorage.removeItem("cinesphere-session");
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
