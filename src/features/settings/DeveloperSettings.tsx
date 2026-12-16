import { Code2 } from "lucide-react";
import { Button } from "../../components/UI";
import type { Preferences } from "../../types";

export function DeveloperSettings({
  preferences,
  busy,
  commit,
}: {
  preferences: Preferences;
  busy: boolean;
  commit: (next: Preferences) => void;
}) {
  return (
    <section className="settings-panel developer-settings">
      <div className="panel-heading">
        <Code2 aria-hidden="true" />
        <h2>Developer tools</h2>
      </div>
      <Button
        id="settings-developer-button"
        className="setting-row"
        aria-pressed={!!preferences.developerButton}
        disabled={busy}
        onClick={() =>
          commit({
            ...preferences,
            developerButton: !preferences.developerButton,
          })
        }
      >
        <span>
          <strong>Floating developer button</strong>
          <small>
            Quick access to appearance controls and diagnostics while browsing.
          </small>
        </span>
        <span>{preferences.developerButton ? "On" : "Off"}</span>
      </Button>
      <h3 id="developer-corner-label">Button position</h3>
      <div
        className="actions"
        role="group"
        aria-labelledby="developer-corner-label"
      >
        {(["left", "right"] as const).map((position) => (
          <Button
            key={position}
            id={`settings-developer-${position}`}
            disabled={busy}
            aria-pressed={
              (preferences.developerButtonPosition ?? "right") === position
            }
            onClick={() =>
              commit({ ...preferences, developerButtonPosition: position })
            }
          >
            Bottom {position}
          </Button>
        ))}
      </div>
    </section>
  );
}
