import { KeyRound } from "lucide-react";
import type { Preferences } from "../../types";
import { Button } from "../../components/UI";
export function CatalogSettings({
  preferences,
  token,
  setToken,
  busy,
  commit,
}: {
  preferences: Preferences;
  token: string;
  setToken: (token: string) => void;
  busy: boolean;
  commit: (preferences: Preferences) => void;
}) {
  return (
    <section className="settings-panel">
      <div className="panel-heading">
        <KeyRound />
        <h2>Connect your catalog</h2>
      </div>
      <p>
        Explore the full TMDB catalog with your personal API Read Access Token.
        Disconnecting returns you to guided setup.
      </p>
      <label htmlFor="token">TMDB Read Access Token</label>
      <input
        id="token"
        data-focus="settings-token"
        type="password"
        autoComplete="off"
        value={token}
        onChange={(event) => setToken(event.target.value)}
        placeholder="Paste your TMDB bearer token"
        spellCheck={false}
      />
      <p className="fine-print">
        The token is stored in IndexedDB on this device and sent only to TMDB.
        Client-side storage cannot keep it secret from someone with access to
        the app.
      </p>
      <div className="actions">
        <Button
          id="settings-connect"
          className="primary"
          disabled={busy}
          onClick={() => commit({ ...preferences, token: token.trim() })}
        >
          {busy ? "Saving…" : token ? "Save connection" : "Disconnect"}
        </Button>
        {preferences.token && (
          <Button
            id="settings-disconnect"
            disabled={busy}
            onClick={() => {
              setToken("");
              void commit({ ...preferences, token: "" });
            }}
          >
            Disconnect
          </Button>
        )}
      </div>
      <span className={`connection-status ${preferences.token ? "live" : ""}`}>
        <i />
        {preferences.token ? "TMDB configured" : "Connection required"}
      </span>
    </section>
  );
}
