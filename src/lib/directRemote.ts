export const isDirectHost = () =>
  Boolean(document.querySelector('meta[name="cinesphere-direct"]'));
export const directProviderEvent = "cinesphere-direct-provider";
export async function directRequest<T>(
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "X-CineSphere-TV": "1",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal,
  });
  if (!response.ok)
    throw new Error("Direct connection unavailable. Try again.");
  return response.status === 204 ? (undefined as T) : response.json();
}
export type RemoteField = { id: string; label: string; type: string };
type TextField = HTMLInputElement | HTMLTextAreaElement;
const generatedFieldIds = new WeakMap<TextField, string>();
let nextFieldId = 0;
const allowedInput = new Set([
  "text",
  "password",
  "search",
  "url",
  "email",
  "tel",
  "number",
]);
export function remoteFields(): Array<{
  element: TextField;
  field: RemoteField;
}> {
  return Array.from(document.querySelectorAll<TextField>("input,textarea"))
    .filter(
      (element) =>
        !element.disabled &&
        !element.readOnly &&
        element.getClientRects().length > 0 &&
        (element instanceof HTMLTextAreaElement ||
          allowedInput.has(element.type)),
    )
    .map((element) => {
      let id =
        element.id || element.dataset.focus || generatedFieldIds.get(element);
      if (!id) {
        id = `remote-field-${++nextFieldId}`;
        generatedFieldIds.set(element, id);
      }
      element.dataset.remoteField = id;
      const label =
        element.labels?.[0]?.textContent?.trim() ||
        element.getAttribute("aria-label") ||
        element.placeholder ||
        "Text field";
      return {
        element,
        field: { id, label: label.slice(0, 160), type: element.type },
      };
    });
}
export type RemoteCommand = {
  id: number;
  type: string;
  key?: string;
  fieldId?: string;
  text?: string;
  delta?: number;
};
export function applyRemoteCommand(command: RemoteCommand) {
  if (command.type === "key") {
    const keys: Record<string, [string, number]> = {
      ArrowUp: ["ArrowUp", 38],
      ArrowDown: ["ArrowDown", 40],
      ArrowLeft: ["ArrowLeft", 37],
      ArrowRight: ["ArrowRight", 39],
      Enter: ["Enter", 13],
      Escape: ["Escape", 10009],
    };
    const mapping = keys[command.key || ""];
    if (!mapping) return;
    const event = new KeyboardEvent("keydown", {
      key: mapping[0],
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(event, "keyCode", { get: () => mapping[1] });
    Object.defineProperty(event, "which", { get: () => mapping[1] });
    (document.activeElement || document).dispatchEvent(event);
    return;
  }
  if (command.type === "text") {
    const target = remoteFields().find(
      ({ field }) => field.id === command.fieldId,
    )?.element;
    if (
      !target ||
      typeof command.text !== "string" ||
      command.text.length > 8192
    )
      return;
    const prototype =
      target instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(
      target,
      command.text,
    );
    target.dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }
  const video = document.querySelector("video");
  if (!video) return;
  if (command.type === "play") void video.play().catch(() => {});
  else if (command.type === "pause") video.pause();
  else if (command.type === "mute") video.muted = !video.muted;
  else if (command.type === "seek" && Number.isFinite(command.delta)) {
    const end = Number.isFinite(video.duration)
      ? video.duration
      : Number.MAX_SAFE_INTEGER;
    video.currentTime = Math.max(
      0,
      Math.min(
        end,
        video.currentTime + Math.max(-10, Math.min(10, command.delta!)),
      ),
    );
  }
}
export function remoteState() {
  const video = document.querySelector("video");
  return {
    title: (
      document.querySelector("[role=dialog] h2, main h1, main h2")
        ?.textContent || "CineSphere"
    ).slice(0, 160),
    fields: remoteFields().map(({ field }) => field),
    playback: video
      ? {
          playing: !video.paused,
          time: Number.isFinite(video.currentTime) ? video.currentTime : 0,
          duration: Number.isFinite(video.duration) ? video.duration : 0,
          muted: video.muted,
        }
      : null,
  };
}
export async function launchDirectEdition() {
  const platform = window.tizen;
  const Control = platform?.ApplicationControl;
  const application = platform?.application;
  if (!application?.launchAppControl || !Control)
    throw new Error(
      "Install CineSphere Direct on your Tizen 9 or newer TV to connect a phone.",
    );
  const control = new Control(
    "http://tizen.org/appcontrol/operation/view",
    "cinesphere-direct://home",
    null,
    null,
    null,
    "GROUP",
  );
  await new Promise<void>((resolve, reject) =>
    application.launchAppControl!(
      control,
      "org.cinesphere.direct",
      resolve,
      () =>
        reject(
          new Error(
            "CineSphere Direct could not open. Install the Direct edition on this TV.",
          ),
        ),
      { onsuccess: () => {}, onfailure: () => {} },
    ),
  );
}
