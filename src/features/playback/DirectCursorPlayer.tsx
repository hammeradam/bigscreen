import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { launchCursorPlayer } from "../../lib/cursorPlayer";
import { rememberPlayerDetails } from "../../lib/playerReturn";
import { focusById } from "../../lib/remote";
import { messageOf } from "../../lib/errors";
import { Button } from "../../components/UI";
import type { WebPlayerProps } from "./webPlayerProps";
export function DirectCursorPlayer({
  url,
  media,
  episode,
  back,
}: WebPlayerProps) {
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setError("");
    rememberPlayerDetails(media, episode);
    const request = new AbortController();
    void launchCursorPlayer(url, { signal: request.signal }).catch(
      (reason: unknown) => {
        if (active && !request.signal.aborted)
          setError(messageOf(reason, "The player could not open."));
      },
    );
    return () => {
      active = false;
      request.abort();
    };
  }, [url, media, episode, attempt]);
  useEffect(() => {
    focusById(error ? "cursor-retry" : "cursor-back");
  }, [error, attempt]);
  return (
    <main className="page">
      <h1>{media.title}</h1>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <p role="status">Opening player…</p>
      )}
      <div className="actions">
        <Button id="cursor-back" onClick={back}>
          <ArrowLeft /> Back to details
        </Button>
        {error && (
          <Button
            id="cursor-retry"
            className="primary"
            onClick={() => setAttempt((value) => value + 1)}
          >
            Try again
          </Button>
        )}
      </div>
    </main>
  );
}
