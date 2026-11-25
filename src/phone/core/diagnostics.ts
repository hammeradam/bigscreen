export type LogEntry = {
  at: string;
  source: "Phone" | "TV" | "Previous TV run";
  level: "info" | "error";
  event: string;
  detail: string;
};
type PhoneEvent = "request" | "connected" | "disconnected" | "control-error";
const operations = new Set([
  "pair",
  "pair-status",
  "state",
  "diagnostics",
  "disconnect",
  "command",
  "key",
  "pointer",
  "play",
  "pause",
  "position",
  "seek",
  "volume",
  "power",
  "next",
  "text",
  "insert",
  "backspace",
  "submit",
  "catalog",
]);
export function createPhoneLog() {
  let entries: LogEntry[] = [];
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((fn) => fn());
  return {
    getSnapshot: () => entries,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    clear() {
      entries = [];
      notify();
    },
    record(
      event: PhoneEvent,
      level: "info" | "error",
      fields: { operation?: string; status?: number } = {},
    ) {
      if (
        !["request", "connected", "disconnected", "control-error"].includes(
          event,
        )
      )
        return;
      const operation = operations.has(fields.operation ?? "")
        ? fields.operation
        : "";
      const status =
        Number.isInteger(fields.status) &&
        fields.status! >= 0 &&
        fields.status! <= 599
          ? `HTTP ${fields.status}`
          : "";
      const detail = [operation, status].filter(Boolean).join(" · ");
      const last = entries[entries.length - 1];
      if (
        level === "error" &&
        last?.event === event &&
        last.level === level &&
        last.detail === detail &&
        Date.now() - Date.parse(last.at) < 5000
      )
        return;
      entries = [
        ...entries.slice(-199),
        { at: new Date().toISOString(), source: "Phone", level, event, detail },
      ];
      notify();
    },
  };
}
export const phoneLog = createPhoneLog();

export function requestOperation(path: string, body?: unknown): string {
  if (path === "/api/command") {
    const type = (body as { type?: unknown } | undefined)?.type;
    return typeof type === "string" && operations.has(type) ? type : "command";
  }
  if (path.startsWith("/api/pair/")) return "pair-status";
  if (path.startsWith("/api/catalog/")) return "catalog";
  const operation = path.slice(5);
  return operations.has(operation) ? operation : "command";
}

const stages = new Set([
  "startup",
  "process-exit",
  "terminate",
  "UnhandledException",
  "SchedulerError",
  "ProviderOpen",
  "ReturnToApp",
  "Pause",
  "Resume",
  "FocusStart",
  "EvaluateStart",
  "EvaluateDispatched",
  "EvaluateComplete",
  "EvaluateFailed",
  "ProviderInput",
  "PageLoaded",
  "PageError",
  "BannerShown",
  "Terminate",
  "DeferredFailed",
  "CaptureRequested",
  "WebOpen",
  "Captured",
  "Claimed",
  "Loading",
  "PlayingNoVideo",
  "VideoPresent",
  "VideoFramesPresented",
  "VideoDecoded",
  "Paused",
  "Ended",
  "Error",
  "Released",
  "CaptureRejected",
  "CaptureTimeout",
  "ProviderError",
  "HandoffExpired",
  "Buffering",
  "Seeking",
  "CaptureRetry",
]);
const failures = new Set([
  "UnsupportedCodec",
  "StartupTimeout",
  "MediaError",
  "StreamError",
  "NetworkError",
  "CaptureQualityUnavailable",
  "CaptureSourceUnproven",
  "CaptureFormatUnsupported",
  "CaptureFetchFailed",
]);
const errorStages = new Set([
  "CaptureRetry",
  "UnhandledException",
  "SchedulerError",
  "EvaluateFailed",
  "PageError",
  "DeferredFailed",
  "Error",
  "CaptureRejected",
  "CaptureTimeout",
  "ProviderError",
  "HandoffExpired",
]);
export type PlayerDiagnostic = {
  at: string | null;
  metricsAt: string | null;
  stage: string;
  provider: string | null;
  transport: string | null;
  failure: string | null;
  attempt: number | null;
  position: number | null;
  duration: number | null;
  width: number | null;
  height: number | null;
  decodedFrames: number | null;
  presentedFrames: number | null;
};
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const date = (value: unknown) =>
  typeof value === "string" && Number.isFinite(Date.parse(value))
    ? new Date(value).toISOString()
    : null;
const number = (value: unknown, max: number) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= 0 &&
  value <= max
    ? value
    : null;
function player(value: unknown): PlayerDiagnostic | null {
  const v = object(value);
  if (typeof v.stage !== "string" || !stages.has(v.stage)) return null;
  return {
    at: date(v.at),
    metricsAt: date(v.metricsAt),
    stage: v.stage,
    provider: ["vidsrc", "vidlink", "cinezo", "vidy"].includes(
      String(v.provider),
    )
      ? String(v.provider)
      : null,
    transport: ["web", "hls", "dash", "hls-fmp4"].includes(String(v.transport))
      ? String(v.transport)
      : null,
    failure: failures.has(String(v.failure)) ? String(v.failure) : null,
    attempt: number(v.attempt, Number.MAX_SAFE_INTEGER),
    position: number(v.position, 86400),
    duration: number(v.duration, 86400),
    width: number(v.width, 8192),
    height: number(v.height, 8192),
    decodedFrames: number(v.decodedFrames, 2147483647),
    presentedFrames: number(v.presentedFrames, 2147483647),
  };
}
export function normalizeDiagnostics(value: unknown) {
  const root = object(value);
  const current = object(root.current);
  const logs: LogEntry[] = [];
  for (const [run, source] of [
    [root.previous, "Previous TV run"],
    [root.current, "TV"],
  ] as const) {
    const r = object(run);
    for (const collection of [r.events, object(r.playback).history]) {
      for (const raw of Array.isArray(collection)
        ? collection.slice(-32)
        : []) {
        const p = player(raw);
        if (!p?.at) continue;
        logs.push({
          at: p.at,
          source,
          event: p.stage,
          level: errorStages.has(p.stage) || p.failure ? "error" : "info",
          detail: [p.provider, p.transport, p.failure]
            .filter(Boolean)
            .join(" · "),
        });
      }
    }
  }
  return {
    available: !!root.current,
    latest: player(object(current.playback).latest),
    logs: logs.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)),
    journalError: typeof root.writeError === "string",
  };
}
export type DiagnosticsSnapshot = ReturnType<typeof normalizeDiagnostics>;
export function playerSummary(
  latest: PlayerDiagnostic | null,
  now = Date.now(),
  context?: { mode: string; hasPlayback: boolean },
) {
  const stageTerminal =
    !latest ||
    [
      "Released",
      "Ended",
      "Error",
      "CaptureRejected",
      "CaptureTimeout",
      "ProviderError",
      "HandoffExpired",
    ].includes(latest.stage);
  const web = context
    ? context.mode === "provider"
    : latest?.transport === "web";
  const terminal = context
    ? !web &&
      (stageTerminal || !context.hasPlayback || latest?.transport === "web")
    : stageTerminal;
  const age = latest?.metricsAt
    ? Math.max(0, Math.floor((now - Date.parse(latest.metricsAt)) / 1000))
    : null;
  return {
    active: !terminal,
    kind: terminal
      ? "No active player"
      : web
        ? "Provider web player"
        : "App video player",
    freshness: terminal
      ? "No active player"
      : web
        ? "Web player metrics unavailable"
        : age === null
          ? "Awaiting metrics"
          : age > 15
            ? `Stale · ${age}s old`
            : "Live",
    resolution:
      !terminal && !web && latest?.width && latest.height
        ? `${latest.width} × ${latest.height}`
        : "Unavailable",
    age,
  };
}
