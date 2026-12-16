import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Code2 } from "lucide-react";
import { Button, Modal } from "../../components/UI";
import { focusableElements } from "../../lib/remote";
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
        className={`developer-button developer-button-${preferences.developerButtonPosition ?? "right"}`}
        aria-label="Open developer menu"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Code2 aria-hidden="true" />
      </Button>
      {open && (
        <DeveloperDialog
          preferences={preferences}
          save={save}
          page={page}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}

function DeveloperDialog({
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
    <Modal
      label="Developer menu"
      initial="developer-backgroundTint"
      onClose={close}
    >
      <div
        className="developer-dialog"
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
        <div className="eyebrow">DEVELOPER TOOLS</div>
        <h2>Developer menu</h2>
        <p className="fine-print">
          Appearance changes are saved on this device. Diagnostics refresh on
          opening or on request.
        </p>
        {toggles.map(([key, label]) => {
          const enabled =
            key === "backgroundTint"
              ? preferences[key] !== false
              : preferences[key];
          return (
            <Button
              key={key}
              id={`developer-${key}`}
              className="setting-row"
              aria-pressed={enabled}
              disabled={busy}
              onClick={() => void commit({ ...preferences, [key]: !enabled })}
            >
              <strong>{label}</strong>
              <span>{enabled ? "On" : "Off"}</span>
            </Button>
          );
        })}
        <p role="status" className="fine-print">
          {notice}
        </p>
        <h3>Diagnostics</h3>
        <dl className="developer-diagnostics">
          {Object.entries(diagnostics).map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <div className="actions">
          <Button
            id="developer-refresh"
            onClick={() => setDiagnostics(snapshot())}
          >
            Refresh diagnostics
          </Button>
          <Button id="developer-close" onClick={close}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}
