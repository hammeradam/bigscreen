import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { launchCursorPlayer } from "../../lib/cursorPlayer";
import { airedNextEpisode, nextSeasonNumber } from "../../lib/nextEpisode";
import { createLaunchId } from "../../platform/directProtocol";
import { postNativeMessage } from "../../platform/nativeBridge";
import { providerContextMessage } from "../phone/handover";
import { catalogKeys } from "../catalog/queries";
import { rememberPlayerDetails } from "../../lib/playerReturn";
import { focusById } from "../../lib/remote";
import { messageOf } from "../../lib/errors";
import { Button } from "../../components/UI";
import type { Episode } from "../../types";
import type { WebPlayerProps } from "./webPlayerProps";
export function DirectCursorPlayer({
  url,
  media,
  client,
  episode,
  back,
}: WebPlayerProps) {
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setError("");
    rememberPlayerDetails(media, episode);
    const request = new AbortController();
    const launchId = createLaunchId();
    // Season lists come from the cache the details flow already filled.
    const following =
      episode === undefined ? null : nextSeasonNumber(media, episode.season);
    const currentSeason = episode
      ? queryClient.getQueryData<Episode[]>(
          catalogKeys.season(client, media, episode.season),
        )
      : undefined;
    const next = airedNextEpisode({
      media,
      episode,
      currentSeason,
      nextSeason:
        following === null
          ? undefined
          : queryClient.getQueryData<Episode[]>(
              catalogKeys.season(client, media, following),
            ),
    });
    // Only the VidSrc open carries a card; Cinezo has no provider Next.
    if (new URL(url).host === "vidsrc.buzz")
      postNativeMessage(providerContextMessage(launchId, media, episode, next));
    void launchCursorPlayer(url, {
      signal: request.signal,
      launchId,
    }).catch((reason: unknown) => {
      if (active && !request.signal.aborted)
        setError(messageOf(reason, "The player could not open."));
    });
    return () => {
      active = false;
      request.abort();
    };
  }, [url, media, client, episode, attempt, queryClient]);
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
