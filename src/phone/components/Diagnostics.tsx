import { useEffect, useState, useSyncExternalStore } from "react";
import type { DirectStatus } from "../../platform/directProtocol";
import {
  normalizeDiagnostics,
  phoneLog,
  playerSummary,
  type DiagnosticsSnapshot,
} from "../core/diagnostics";
import { formatTime } from "../core/playback";
import { loadToken, request } from "../core/transport";

export function Diagnostics({
  connected,
  status: tvStatus,
}: {
  connected: boolean;
  status: DirectStatus | null;
}) {
  const phone = useSyncExternalStore(phoneLog.subscribe, phoneLog.getSnapshot);
  const [snapshot, setSnapshot] = useState<DiagnosticsSnapshot>(() =>
    normalizeDiagnostics(null),
  );
  const [error, setError] = useState("");
  const [updated, setUpdated] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now);
  const [errorsOnly, setErrorsOnly] = useState(false);
  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active: AbortController | null = null;
    async function refresh() {
      if (disposed || document.hidden || !connected || active) return;
      const controller = new AbortController();
      active = controller;
      try {
        const raw = await request(
          "/api/diagnostics",
          undefined,
          loadToken(),
          controller.signal,
        );
        if (disposed || controller.signal.aborted) return;
        const next = normalizeDiagnostics(raw);
        setSnapshot(next);
        setUpdated(Date.now());
        setError(
          next.available ? "" : "TV diagnostics unavailable on this host.",
        );
      } catch (failure) {
        if (!disposed && !controller.signal.aborted) {
          const code = (failure as { status?: number }).status;
          setError(
            code === 404
              ? "TV diagnostics unavailable. Update the TV app."
              : code === 401 || code === 403
                ? "Pair this phone again to view TV diagnostics."
                : "TV diagnostics refresh failed. Showing the last sample.",
          );
        }
      } finally {
        if (active === controller) active = null;
        if (!disposed && !document.hidden && connected)
          timer = setTimeout(refresh, 2000);
      }
    }
    function visibility() {
      clearTimeout(timer);
      if (document.hidden) active?.abort();
      else void refresh();
    }
    document.addEventListener("visibilitychange", visibility);
    void refresh();
    return () => {
      disposed = true;
      clearTimeout(timer);
      active?.abort();
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [connected]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const p = snapshot.latest;
  const summary = playerSummary(p, now, {
    mode: tvStatus?.mode ?? "app",
    hasPlayback: connected && !!tvStatus?.playback,
  });
  const stale =
    !connected || !!error || updated === null || now - updated > 10000;
  const web = summary.kind === "Provider web player";
  const metricsFresh =
    !stale &&
    summary.active &&
    !web &&
    summary.age !== null &&
    summary.age <= 15;
  const playback = connected ? tvStatus?.playback : null;
  const logs = [...snapshot.logs, ...phone].sort(
    (a, b) => Date.parse(b.at) - Date.parse(a.at),
  );
  const visible = errorsOnly
    ? logs.filter((entry) => entry.level === "error")
    : logs;
  function download() {
    const report = {
      exportedAt: new Date().toISOString(),
      fetchedAt: updated === null ? null : new Date(updated).toISOString(),
      stale: stale || (summary.active && !metricsFresh),
      transportFresh: !stale,
      metricsFresh,
      tv: snapshot,
      phone,
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "cinesphere-diagnostics.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section className="diagnostics" aria-labelledby="diagnostics-heading">
      <span className="eyebrow">LIVE DEBUGGING</span>
      <h2 id="diagnostics-heading">Diagnostics</h2>
      <p className="diagnostics-status" role="status">
        {!connected
          ? "TV disconnected · showing retained diagnostics"
          : error ||
            (stale
              ? "Awaiting fresh TV diagnostics"
              : "TV diagnostics connected")}
      </p>
      <div className="diagnostics-player">
        <h3>Current player</h3>
        <p>
          {connected
            ? tvStatus?.title || "CineSphere"
            : "Unavailable while disconnected"}
        </p>
        <dl>
          <dt>TV mode</dt>
          <dd>
            {connected ? (tvStatus?.mode ?? "Unavailable") : "Unavailable"}
          </dd>
          <dt>Metrics</dt>
          <dd>{stale ? "Stale / unavailable" : summary.freshness}</dd>
          <dt>Player / provider</dt>
          <dd>
            {summary.kind}
            {summary.active && p?.provider ? ` · ${p.provider}` : ""}
          </dd>
          <dt>Transport</dt>
          <dd>
            {web
              ? "web"
              : summary.active
                ? (p?.transport ?? "Unavailable")
                : "Unavailable"}
          </dd>
          <dt>Last diagnostic stage</dt>
          <dd>{p?.stage ?? "Unavailable"}</dd>
          <dt>Resolution</dt>
          <dd>{summary.resolution}</dd>
          <dt>Position / duration</dt>
          <dd>
            {web && playback
              ? `${formatTime(playback.time)} / ${formatTime(playback.duration)}`
              : summary.active &&
                  p?.position !== null &&
                  p?.duration !== null &&
                  p
                ? `${formatTime(p.position)} / ${formatTime(p.duration)}`
                : "Unavailable"}
          </dd>
          <dt>Decoded / presented</dt>
          <dd>
            {summary.active && !web
              ? `${p?.decodedFrames ?? "Unavailable"} / ${p?.presentedFrames ?? "Unavailable"}`
              : "Unavailable"}
          </dd>
          <dt>Metrics sampled</dt>
          <dd>
            {p?.metricsAt
              ? `${new Date(p.metricsAt).toLocaleTimeString()} (${summary.age}s ago)`
              : "Unavailable"}
          </dd>
          <dt>Last failure</dt>
          <dd>{p?.failure ?? "None reported"}</dd>
        </dl>
      </div>
      {snapshot.journalError && (
        <p role="alert">The TV could not persist its diagnostic journal.</p>
      )}
      <div className="diagnostics-tools">
        <label>
          <input
            type="checkbox"
            checked={errorsOnly}
            onChange={(e) => setErrorsOnly(e.target.checked)}
          />{" "}
          Errors only
        </label>
        <button onClick={download}>Export JSON</button>
      </div>
      <h3>
        Event log <span>({visible.length})</span>
      </h3>
      <p className="diagnostics-hint">
        TV history is bounded. Phone logs last until this page closes. Export
        excludes credentials and typed text.
      </p>
      <ol className="diagnostics-log">
        {visible.map((entry, index) => (
          <li
            key={`${entry.at}-${entry.source}-${index}`}
            className={entry.level === "error" ? "is-error" : ""}
          >
            <div>
              <span>
                {entry.source} · {entry.level}
              </span>
              <time dateTime={entry.at}>
                {new Date(entry.at).toLocaleTimeString()}
              </time>
            </div>
            <strong>{entry.event}</strong>
            {entry.detail && <p>{entry.detail}</p>}
          </li>
        ))}
      </ol>
      {!visible.length && (
        <p>No {errorsOnly ? "errors" : "events"} recorded yet.</p>
      )}
    </section>
  );
}
