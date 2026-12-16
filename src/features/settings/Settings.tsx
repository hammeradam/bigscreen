import { DeveloperSettings } from "./DeveloperSettings";
import type { Preferences } from "../../types";
import { CatalogSettings } from "./CatalogSettings";
import { PlaybackSettings } from "./PlaybackSettings";
import { SettingsFooter } from "./SettingsFooter";
import { useSettingsCommit } from "./useSettingsCommit";
export function Settings({
  preferences,
  save,
}: {
  preferences: Preferences;
  save: (preferences: Preferences) => Promise<boolean>;
}) {
  const { token, setToken, busy, notice, commit } = useSettingsCommit(
    preferences,
    save,
  );
  return (
    <main className="settings-page page">
      <div className="eyebrow">MAKE YOURSELF AT HOME</div>
      <h1>Settings</h1>
      <p className="page-description">
        Your cinema. Your preferences. Stored on this TV.
      </p>
      <div className="settings-columns">
        <CatalogSettings
          preferences={preferences}
          token={token}
          setToken={setToken}
          busy={busy}
          commit={commit}
        />
        <PlaybackSettings
          preferences={preferences}
          busy={busy}
          commit={commit}
        />
      </div>
      <DeveloperSettings
        preferences={preferences}
        busy={busy}
        commit={commit}
      />
      <SettingsFooter notice={notice} />
    </main>
  );
}
