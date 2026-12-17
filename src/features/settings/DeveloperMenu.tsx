import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Code2 } from "lucide-react";
import { Button } from "../../components/UI";
import { Switch } from "../../components/Switch";
import { focusableElements, focusById } from "../../lib/remote";
import { useLatest } from "../../app/useLatest";
import { isDirectHost } from "../../platform/runtime";
import { useSettingsCommit } from "./useSettingsCommit";
import { catalogKeys } from "../catalog/queries";
import { defaults, type Preferences } from "../../types";

const toggles = [
  ["backgroundTint", "Background tint"],
  ["reducedMotion", "Reduce motion"],
  ["largeText", "Larger interface text"],
] as const;

export function DeveloperMenu({
  preferences,
  save,
  open,
  setOpen,
  page,
}: {
  preferences: Preferences;
  save: (next: Preferences) => Promise<boolean>;
  open: boolean;
  setOpen: (open: boolean) => void;
  page: string;
}) {
  return (
    <>
      <Button
        id="developer-button"
        className="developer-button"
        aria-label="Open developer menu"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? "developer-popover" : undefined}
        onClick={() => setOpen(!open)}
      >
        <Code2 aria-hidden="true" />
      </Button>
      {open && (
        <DeveloperPopover
          preferences={preferences}
          save={save}
          page={page}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}

function DeveloperPopover({
  preferences,
  save,
  page,
  close,
}: {
  preferences: Preferences;
  save: (next: Preferences) => Promise<boolean>;
  page: string;
  close: () => void;
}) {
  const panel = useRef<HTMLElement>(null);
  const closeRef = useLatest(close);
  useEffect(() => {
    focusById("developer-backgroundTint", { preventScroll: true });
    const outside = (event: PointerEvent) => {
      const target = event.target as Element;
      if (
        !panel.current?.contains(target) &&
        !target.closest('[data-focus="developer-button"]')
      )
        closeRef.current();
    };
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      setTimeout(() => {
        if (document.activeElement === document.body)
          focusById("developer-button", { preventScroll: true });
      }, 0);
    };
  }, [closeRef]);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [toolBusy, setToolBusy] = useState(false);
  const [toolNotice, setToolNotice] = useState("");
  const queryClient = useQueryClient();
  const { busy, notice, commit } = useSettingsCommit(preferences, save);
  const snapshot = () => {
    const queries = queryClient
      .getQueryCache()
      .getAll()
      .filter((query) => query.queryKey[0] === "catalog");
    return {
      host: isDirectHost() ? "CineSphere Direct" : "Browser",
      page,
      viewport: `${window.innerWidth} × ${window.innerHeight} · ${window.devicePixelRatio}× pixel ratio`,
      connection: navigator.onLine ? "Online" : "Offline",
      language: preferences.language,
      provider: preferences.playbackProvider,
      catalog: `${queries.length} cached · ${queries.filter((q) => q.state.fetchStatus === "fetching").length} fetching · ${queries.filter((q) => q.state.status === "error").length} failed`,
    };
  };
  const [diagnostics, setDiagnostics] = useState(snapshot);
  const refreshCatalog = async () => {
    setToolBusy(true);
    setToolNotice("");
    try {
      await queryClient.invalidateQueries(
        { queryKey: catalogKeys.root, refetchType: "active" },
        { throwOnError: true },
      );
      setDiagnostics(snapshot());
      setToolNotice("Catalog refreshed.");
    } catch {
      setToolNotice(
        "Catalog refresh failed. Check your connection and try again.",
      );
    } finally {
      setToolBusy(false);
    }
  };
  const copyDiagnostics = async () => {
    setToolNotice("");
    const current = snapshot();
    setDiagnostics(current);
    try {
      await navigator.clipboard.writeText(JSON.stringify(current, null, 2));
      setToolNotice("Diagnostics copied.");
    } catch {
      setToolNotice("Clipboard unavailable. Diagnostics are shown below.");
    }
  };
  return (
    <section
      ref={panel}
      id="developer-popover"
      role="dialog"
      aria-label="Developer menu"
      className="developer-popover"
      data-focus-scope
    >
      <div
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const elements = focusableElements(event.currentTarget);
          const index = elements.indexOf(document.activeElement as HTMLElement);
          event.preventDefault();
          elements[
            (index + (event.shiftKey ? -1 : 1) + elements.length) %
              elements.length
          ]?.focus();
        }}
      >
        <h2>Developer tools</h2>
        {toggles.map(([key, label]) => {
          const enabled =
            key === "backgroundTint"
              ? preferences[key] !== false
              : preferences[key];
          return (
            <Switch
              key={key}
              id={`developer-${key}`}
              label={label}
              checked={enabled}
              disabled={busy || toolBusy}
              onChange={(checked) => {
                setToolNotice("");
                void commit({ ...preferences, [key]: checked });
              }}
            />
          );
        })}
        <Button
          id="developer-controls"
          className="developer-diagnostics-toggle"
          aria-expanded={showControls}
          onClick={() => setShowControls(!showControls)}
        >
          {showControls ? "Fewer controls" : "More controls"}
        </Button>
        {showControls && (
          <div className="developer-extra-controls">
            {(
              [
                ["pageTransitions", "Page transitions"],
                ["focusTargets", "Focus targets"],
                ["layoutBounds", "Layout bounds"],
              ] as const
            ).map(([key, label]) => (
              <Switch
                key={key}
                id={`developer-${key}`}
                label={label}
                checked={
                  key === "pageTransitions"
                    ? preferences[key] !== false
                    : !!preferences[key]
                }
                disabled={busy || toolBusy}
                onChange={(checked) => {
                  setToolNotice("");
                  void commit({ ...preferences, [key]: checked });
                }}
              />
            ))}
            <p className="fine-print">
              Overlays highlight remote targets and page sections. Reduce motion
              also disables page transitions.
            </p>
            <div className="actions">
              <Button
                id="developer-catalog-refresh"
                disabled={busy || toolBusy}
                onClick={() => void refreshCatalog()}
              >
                {toolBusy ? "Refreshing…" : "Refresh catalog"}
              </Button>
              <Button
                id="developer-reset-appearance"
                disabled={busy || toolBusy}
                onClick={() => {
                  setToolNotice("");
                  void commit({
                    ...preferences,
                    backgroundTint: defaults.backgroundTint,
                    reducedMotion: defaults.reducedMotion,
                    largeText: defaults.largeText,
                    pageTransitions: defaults.pageTransitions,
                    focusTargets: defaults.focusTargets,
                    layoutBounds: defaults.layoutBounds,
                  });
                }}
              >
                Reset appearance
              </Button>
            </div>
          </div>
        )}
        <p role="status" className="fine-print">
          {toolNotice || notice}
        </p>
        <Button
          id="developer-diagnostics"
          className="developer-diagnostics-toggle"
          aria-expanded={showDiagnostics}
          onClick={() => setShowDiagnostics(!showDiagnostics)}
        >
          {showDiagnostics ? "Hide diagnostics" : "Show diagnostics"}
        </Button>
        {showDiagnostics && (
          <dl className="developer-diagnostics">
            {Object.entries(diagnostics).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="actions">
          {showDiagnostics && (
            <Button
              id="developer-refresh"
              onClick={() => setDiagnostics(snapshot())}
            >
              Refresh diagnostics
            </Button>
          )}
          {showDiagnostics && (
            <Button id="developer-copy" onClick={() => void copyDiagnostics()}>
              Copy diagnostics
            </Button>
          )}
          <Button id="developer-close" onClick={close}>
            Close
          </Button>
        </div>
      </div>
    </section>
  );
}
