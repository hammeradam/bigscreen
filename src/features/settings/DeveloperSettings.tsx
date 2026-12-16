import { Code2 } from "lucide-react";
import { Switch } from "../../components/Switch";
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
      <Switch
        id="settings-developer-button"
        label="Floating developer button"
        description="Quick access to appearance controls and diagnostics while browsing."
        checked={!!preferences.developerButton}
        disabled={busy}
        onChange={(checked) =>
          commit({ ...preferences, developerButton: checked })
        }
      />
    </section>
  );
}
