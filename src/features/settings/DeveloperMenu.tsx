import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Code2 } from "lucide-react";
import { Button } from "../../components/UI";
import { Switch } from "../../components/Switch";
import { focusableElements, focusById } from "../../lib/remote";
import { useLatest } from "../../app/useLatest";
import { isDirectHost } from "../../platform/runtime";
import { useSettingsCommit } from "./useSettingsCommit";
import type { Preferences } from "../../types";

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
              disabled={busy}
              onChange={(checked) =>
                void commit({ ...preferences, [key]: checked })
              }
            />
          );
        })}
        <p role="status" className="fine-print">
          {notice}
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
          <Button id="developer-close" onClick={close}>
            Close
          </Button>
        </div>
      </div>
    </section>
  );
}
