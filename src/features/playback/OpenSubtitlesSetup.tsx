import { useState } from "react";
import { Button } from "../../components/UI";
import { openSubtitlesRequest } from "../../lib/openSubtitles";
export function OpenSubtitlesSetup({
  onSaved,
  onDisconnected,
  signal,
}: {
  onSaved: () => void;
  onDisconnected: () => void;
  signal: AbortSignal;
}) {
  const [apiKey, setApiKey] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const save = async () => {
    setBusy(true);
    setMessage("");
    try {
      await openSubtitlesRequest(
        "configure",
        { apiKey, username, password },
        signal,
      );
      if (signal.aborted) return;
      setApiKey("");
      setUsername("");
      setPassword("");
      onSaved();
    } catch (error) {
      if (!signal.aborted) setMessage((error as Error).message);
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  };
  return (
    <div className="opensubtitles-form">
      <p>
        Create an API key at OpenSubtitles.com → API consumers. Add your account
        for its download allowance. Credentials are stored privately on this TV.
      </p>
      <label htmlFor="opensubs-key">API key</label>
      <input
        id="opensubs-key"
        data-focus="opensubs-key"
        type="password"
        autoComplete="off"
        value={apiKey}
        onChange={(e) => setApiKey(e.target.value)}
        disabled={busy}
      />
      <label htmlFor="opensubs-user">Username (optional)</label>
      <input
        id="opensubs-user"
        data-focus="opensubs-user"
        autoComplete="off"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        disabled={busy}
      />
      <label htmlFor="opensubs-password">Password (optional)</label>
      <input
        id="opensubs-password"
        data-focus="opensubs-password"
        type="password"
        autoComplete="off"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        disabled={busy}
      />
      {message && <p role="alert">{message}</p>}
      <Button
        id="opensubs-save"
        disabled={busy || !apiKey.trim()}
        onClick={() => void save()}
      >
        {busy ? "Saving…" : "Save OpenSubtitles setup"}
      </Button>
      <Button
        id="opensubs-disconnect"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await openSubtitlesRequest("disconnect", {}, signal);
            if (signal.aborted) return;
            setMessage("OpenSubtitles disconnected.");
            onDisconnected();
          } catch (error) {
            if (!signal.aborted) setMessage((error as Error).message);
          } finally {
            if (!signal.aborted) setBusy(false);
          }
        }}
      >
        Disconnect OpenSubtitles
      </Button>
    </div>
  );
}
