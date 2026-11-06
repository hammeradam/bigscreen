import {
  commandBackspaceLimit,
  commandTextLimit,
  type DirectCommands,
  type DirectStatus,
  type NowPlaying,
  type RemoteCommand,
  type RemoteField,
} from "../../platform/directProtocol";
import { messageOf } from "../../lib/errors";
import { currentNowPlaying } from "./nowPlaying";

export type PhoneControllerState = {
  status?: DirectStatus;
  error?: string;
};
export type PhoneControllerPorts = {
  status: (signal: AbortSignal) => Promise<DirectStatus>;
  commands: (signal: AbortSignal) => Promise<DirectCommands>;
  report: (body: unknown, signal: AbortSignal) => Promise<unknown>;
  dispatch: (command: RemoteCommand) => Promise<void>;
  visible: () => boolean;
  onChange: (state: PhoneControllerState) => void;
  pollIntervalMs?: number;
};
const samePairing = (a: DirectStatus["pairing"], b: DirectStatus["pairing"]) =>
  a === b || (!!a && !!b && a.url === b.url && a.expiresAt === b.expiresAt);
const samePending = (a: DirectStatus["pending"], b: DirectStatus["pending"]) =>
  a === b ||
  (!!a && !!b && a.id === b.id && a.name === b.name && a.code === b.code);
const sameFields = (a?: RemoteField[], b?: RemoteField[]) =>
  a === b ||
  (!!a &&
    !!b &&
    a.length === b.length &&
    a.every(
      (field, index) =>
        field.id === b[index].id &&
        field.label === b[index].label &&
        field.type === b[index].type,
    ));
const samePlayback = (
  a: NonNullable<DirectStatus["playback"]> | null | undefined,
  b: NonNullable<DirectStatus["playback"]> | null | undefined,
) =>
  a === b ||
  (!!a &&
    !!b &&
    a.playing === b.playing &&
    a.time === b.time &&
    a.duration === b.duration &&
    a.muted === b.muted);
const sameNowPlaying = (a?: NowPlaying | null, b?: NowPlaying | null) =>
  a === b ||
  (!!a &&
    !!b &&
    a.title === b.title &&
    a.poster === b.poster &&
    a.type === b.type &&
    a.season === b.season &&
    a.episode === b.episode &&
    a.episodeTitle === b.episodeTitle &&
    a.hasNext === b.hasNext);
const samePhones = (a?: DirectStatus["phones"], b?: DirectStatus["phones"]) =>
  a === b ||
  (!!a &&
    !!b &&
    a.length === b.length &&
    a.every(
      (phone, index) =>
        phone.id === b[index].id &&
        phone.name === b[index].name &&
        phone.connected === b[index].connected &&
        phone.lastUsed === b[index].lastUsed,
    ));
const sameDevice = (a?: DirectStatus["device"], b?: DirectStatus["device"]) =>
  a === b ||
  (!!a &&
    !!b &&
    a.canPowerOff === b.canPowerOff &&
    (a.volume === b.volume ||
      (!!a.volume &&
        !!b.volume &&
        a.volume.level === b.volume.level &&
        a.volume.max === b.volume.max &&
        a.volume.muted === b.volume.muted)));
const sameStatus = (a?: DirectStatus, b?: DirectStatus) =>
  a === b ||
  (!!a &&
    !!b &&
    a.protocolVersion === b.protocolVersion &&
    a.hostRevision === b.hostRevision &&
    samePairing(a.pairing, b.pairing) &&
    samePending(a.pending, b.pending) &&
    a.paired === b.paired &&
    a.phoneName === b.phoneName &&
    samePhones(a.phones, b.phones) &&
    a.mode === b.mode &&
    a.title === b.title &&
    sameFields(a.fields, b.fields) &&
    samePlayback(a.playback, b.playback) &&
    sameNowPlaying(a.nowPlaying, b.nowPlaying) &&
    sameDevice(a.device, b.device));
export function samePhoneState(
  a: PhoneControllerState,
  b: PhoneControllerState,
) {
  return a.error === b.error && sameStatus(a.status, b.status);
}
export function createPhoneController(ports: PhoneControllerPorts) {
  const pollIntervalMs = ports.pollIntervalMs ?? 450;
  let state: PhoneControllerState = {};
  let running = false;
  let epoch = 0;
  let lastCommand = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let request: AbortController | undefined;
  const publish = (patch: Partial<PhoneControllerState>) => {
    const next = { ...state, ...patch };
    const changed = !samePhoneState(state, next);
    state = next;
    if (changed) ports.onChange(state);
  };
  const schedule = (delay = pollIntervalMs) => {
    clearTimeout(timer);
    timer = setTimeout(() => void cycle(), delay);
  };
  const report = (error: unknown) => {
    if ((error as { name?: string })?.name === "AbortError") return;
    publish({
      error: messageOf(error, "Direct connection unavailable. Try again."),
    });
  };
  const cycle = async () => {
    if (!running) return;
    const current = epoch;
    request?.abort();
    const active = new AbortController();
    request = active;
    try {
      const status = await ports.status(active.signal);
      if (!running || current !== epoch) return;
      publish({ status, error: "" });
      const response = await ports.commands(active.signal);
      if (!running || current !== epoch) return;
      // If the host moved between the status and command requests, the batch
      // was accepted for a screen that no longer exists. Drop it rather than
      // acting on the new screen with stale intent.
      const stale =
        status.hostRevision !== undefined &&
        response.hostRevision !== undefined &&
        status.hostRevision !== response.hostRevision;
      if (!stale) {
        for (const command of response.commands) {
          if (!Number.isSafeInteger(command.id) || command.id <= lastCommand)
            continue;
          // Advance before applying so a failed command is never replayed.
          lastCommand = command.id;
          if (ports.visible() && response.paired) await ports.dispatch(command);
          if (!running || current !== epoch) return;
        }
        await ports.report(remoteState(), active.signal);
      }
    } catch (error) {
      if (!running || current !== epoch) return;
      report(error);
    } finally {
      if (request === active) request = undefined;
    }
    if (running && current === epoch) schedule();
  };
  return {
    start() {
      if (running) return;
      running = true;
      void cycle();
    },
    stop() {
      running = false;
      epoch++;
      request?.abort();
      clearTimeout(timer);
    },
    suspend() {
      epoch++;
      request?.abort();
      publish({ status: undefined, error: "" });
      if (running) schedule();
    },
    async refresh() {
      const current = epoch;
      try {
        const status = await ports.status(new AbortController().signal);
        if (running && current === epoch) publish({ status, error: "" });
      } catch (error) {
        if (running && current === epoch) report(error);
      }
    },
    state: () => state,
  };
}
export type PhoneController = ReturnType<typeof createPhoneController>;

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
function fieldTarget(fieldId?: string) {
  if (!fieldId) return undefined;
  return remoteFields().find(({ field }) => field.id === fieldId)?.element;
}

function setFieldValue(
  target: HTMLInputElement | HTMLTextAreaElement,
  value: string,
  caret: number,
) {
  const prototype =
    target instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(target, value);
  target.dispatchEvent(new Event("input", { bubbles: true }));
  try {
    target.setSelectionRange(caret, caret);
  } catch {
    // Number and email inputs do not expose a text selection.
  }
}

function insertText(
  target: HTMLInputElement | HTMLTextAreaElement,
  text: string,
) {
  const start = target.selectionStart ?? target.value.length;
  const end = target.selectionEnd ?? start;
  const next = target.value.slice(0, start) + text + target.value.slice(end);
  setFieldValue(target, next, start + text.length);
}

function backspace(
  target: HTMLInputElement | HTMLTextAreaElement,
  count: number,
) {
  const start = target.selectionStart ?? target.value.length;
  const end = target.selectionEnd ?? start;
  const from = Math.max(0, Math.min(start, end) - count);
  const next = target.value.slice(0, from) + target.value.slice(end);
  setFieldValue(target, next, from);
}

function moveField(command: RemoteCommand) {
  const fields = remoteFields();
  const current = fields.findIndex(
    ({ element }) => element === document.activeElement,
  );
  let index = current;
  if (command.fieldId)
    index = fields.findIndex(({ field }) => field.id === command.fieldId);
  else if (command.direction)
    index =
      current < 0
        ? command.direction === "next"
          ? 0
          : fields.length - 1
        : current + (command.direction === "next" ? 1 : -1);
  const target =
    fields[Math.max(0, Math.min(fields.length - 1, index))]?.element;
  if (!target) return;
  target.focus();
  try {
    target.setSelectionRange(target.value.length, target.value.length);
  } catch {
    // Number and email inputs do not expose a text selection.
  }
}

function submitField() {
  const target = document.activeElement;
  if (
    !(target instanceof HTMLInputElement) &&
    !(target instanceof HTMLTextAreaElement)
  )
    return;
  const event = new KeyboardEvent("keydown", {
    key: "Enter",
    code: "Enter",
    bubbles: true,
    cancelable: true,
  });
  Object.defineProperty(event, "keyCode", { get: () => 13 });
  Object.defineProperty(event, "which", { get: () => 13 });
  if (target.dispatchEvent(event) && target.form) target.form.requestSubmit();
}

export async function applyRemoteCommand(
  command: RemoteCommand,
  cast?: (command: RemoteCommand) => void | Promise<void>,
  next?: () => void | Promise<void>,
) {
  if (command.type === "cast") {
    // Navigation and provider setup are async. Await them so the batch commit
    // and the following command cannot overtake the cast target.
    await cast?.(command);
    return;
  }
  if (command.type === "next") {
    await next?.();
    return;
  }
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
  if (command.type === "field") {
    moveField(command);
    return;
  }
  if (command.type === "submit") {
    submitField();
    return;
  }
  if (command.type === "insert") {
    const target = fieldTarget(command.fieldId);
    if (
      !target ||
      typeof command.text !== "string" ||
      command.text.length === 0 ||
      command.text.length > commandTextLimit
    )
      return;
    target.focus();
    insertText(target, command.text);
    return;
  }
  if (command.type === "backspace") {
    const target = fieldTarget(command.fieldId);
    const count = command.count;
    if (
      !target ||
      typeof count !== "number" ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > commandBackspaceLimit
    )
      return;
    target.focus();
    backspace(target, count);
    return;
  }
  if (command.type === "text") {
    const target = fieldTarget(command.fieldId);
    if (
      !target ||
      typeof command.text !== "string" ||
      command.text.length > commandTextLimit
    )
      return;
    target.focus();
    setFieldValue(target, command.text, command.text.length);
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
  } else if (
    command.type === "position" &&
    typeof command.position === "number" &&
    Number.isFinite(command.position)
  ) {
    const end = Number.isFinite(video.duration)
      ? Math.max(0, video.duration - 0.1)
      : command.position;
    video.currentTime = Math.max(0, Math.min(end, command.position));
  }
}
let phoneNotice = "";
export function setPhoneNotice(message: string) {
  phoneNotice = message.slice(0, 200);
}
export function remoteState() {
  const video = document.querySelector("video");
  const notice = phoneNotice;
  phoneNotice = "";
  return {
    title: (
      document.querySelector("[role=dialog] h2")?.textContent ||
      document.querySelector("main h1, main h2")?.textContent ||
      "CineSphere"
    ).slice(0, 160),
    fields: remoteFields().map(({ field }) => field),
    nowPlaying: currentNowPlaying(),
    playback: video
      ? {
          playing: !video.paused,
          time: Number.isFinite(video.currentTime) ? video.currentTime : 0,
          duration: Number.isFinite(video.duration) ? video.duration : 0,
          muted: video.muted,
        }
      : null,
    notice,
  };
}
