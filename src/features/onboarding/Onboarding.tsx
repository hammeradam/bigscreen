import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Film, KeyRound } from "lucide-react";
import { validateToken } from "../../lib/connection";
import { Button } from "../../components/UI";

export function Onboarding({
  started,
  start,
  connect,
}: {
  started: boolean;
  start: (value: boolean) => void;
  connect: (token: string) => Promise<boolean>;
}) {
  const [token, setToken] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController>();
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!started) {
      request.current?.abort();
      setBusy(false);
      setError("");
    }
  }, [started]);
  const submit = async () => {
    if (busy) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      await validateToken(token, controller.signal);
      if (!controller.signal.aborted && !(await connect(token.trim())))
        setError(
          "Connection verified, but settings couldn’t be saved on this device. Please try again.",
        );
    } catch (reason) {
      if (!controller.signal.aborted)
        setError(
          reason instanceof Error
            ? reason.message
            : "Connection failed. Please try again.",
        );
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  };
  return (
    <main className="onboarding scroll-page">
      <div className="onboarding-brand">
        <img src="./logo.png" alt="" /> CineSphere<span>FIRST-TIME SETUP</span>
      </div>
      {!started ? (
        <section className="welcome-panel">
          <div className="onboarding-symbol">
            <Film size={48} />
          </div>
          <div className="eyebrow">A WORLD OF STORIES, CONNECTED BY YOU</div>
          <h1>Your cinema starts here</h1>
          <p>
            Connect your TMDB account to discover movies and series, explore
            their stories, and build your watchlist.
          </p>
          <div className="setup-benefits">
            <span>01 · Get your TMDB token</span>
            <span>02 · Connect this device</span>
            <span>03 · Find your next watch</span>
          </div>
          <Button
            id="onboarding-start"
            className="primary"
            onClick={() => start(true)}
          >
            <span>Get started</span> <ArrowRight />
          </Button>
          <p className="fine-print">
            You’ll need a TMDB API Read Access Token. TMDB provides artwork and
            title information; it does not provide video streams.
          </p>
        </section>
      ) : (
        <section className="connect-panel">
          <Button
            id="onboarding-back"
            className="text-button"
            onClick={() => start(false)}
          >
            <ArrowLeft /> Back
          </Button>
          <div className="eyebrow">CONNECT YOUR CATALOG</div>
          <h1>One connection. A world of cinema.</h1>
          <div className="onboarding-columns">
            <div className="setup-guide">
              <ol>
                <li>
                  <strong>Open TMDB on your computer</strong>
                  <p>Create an account or sign in, then open Settings → API.</p>
                  <a
                    data-focus="onboarding-link"
                    href="https://www.themoviedb.org/settings/api"
                    target="_blank"
                    rel="noreferrer"
                  >
                    themoviedb.org/settings/api ↗
                  </a>
                </li>
                <li>
                  <strong>Request API access</strong>
                  <p>
                    Complete TMDB’s application and accept its terms. API
                    registration works best in a desktop browser.
                  </p>
                </li>
                <li>
                  <strong>Copy your Read Access Token</strong>
                  <p>
                    Choose the long “API Read Access Token”, not the shorter
                    “API Key (v3 auth)”. Enter it on this device.
                  </p>
                </li>
              </ol>
            </div>
            <form
              className="setup-form"
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              <KeyRound />
              <h2>Connect to TMDB</h2>
              <label htmlFor="onboarding-token">TMDB Read Access Token</label>
              <input
                id="onboarding-token"
                data-focus="onboarding-token"
                type={visible ? "text" : "password"}
                value={token}
                readOnly={busy}
                onChange={(event) => setToken(event.target.value)}
                autoComplete="off"
                spellCheck={false}
                aria-describedby="token-help"
                aria-invalid={!!error}
                placeholder="Enter your API Read Access Token"
              />
              <Button
                type="button"
                id="onboarding-reveal"
                className="text-button"
                aria-pressed={visible}
                onClick={() => setVisible(!visible)}
              >
                {visible ? "Hide token" : "Show token"}
              </Button>
              <p className="fine-print" id="token-help">
                Saved only on this device and sent to TMDB. You can change or
                disconnect it in Settings.
              </p>
              {error && (
                <p className="error-text setup-error" role="alert">
                  {error}
                </p>
              )}
              <Button
                type="submit"
                id="onboarding-connect"
                className="primary"
                aria-disabled={busy}
              >
                <span>
                  {busy ? "Checking connection…" : "Connect & start browsing"}
                </span>
                <ArrowRight />
              </Button>
              <p className="fine-print" role="status">
                {busy
                  ? "Verifying your token with TMDB…"
                  : "Your existing watchlist and progress stay on this device."}
              </p>
            </form>
          </div>
        </section>
      )}
      <p className="onboarding-credit">
        This product uses the TMDB API but is not endorsed or certified by TMDB.
      </p>
    </main>
  );
}
