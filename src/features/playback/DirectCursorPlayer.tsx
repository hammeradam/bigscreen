import { rememberStreamTarget } from "./streamReturn";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { launchCursorPlayer } from "../../lib/cursorPlayer";
import { airedNextEpisode, nextSeasonNumber } from "../../lib/nextEpisode";
import { createLaunchId } from "../../platform/directProtocol";
import { postNativeMessage } from "../../platform/nativeBridge";
import { providerContextMessage } from "../phone/handover";
import { catalogKeys, seasonQuery } from "../catalog/queries";
import { rememberPlayerDetails } from "../../lib/playerReturn";
import { focusById } from "../../lib/remote";
import { messageOf } from "../../lib/errors";
import { Button } from "../../components/UI";
import { providerNames } from "../../lib/providers";
import type { Episode } from "../../types";
import type { WebPlayerProps } from "./webPlayerProps";
// A provider launch must not wait on the catalog: without a target the card
// simply has no Next, but the provider still has to open.
const nextSeasonWaitMs = 2000;
function withTimeout<T>(value: Promise<T>): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    value,
    new Promise<undefined>((resolve) => {
      timer = setTimeout(() => resolve(undefined), nextSeasonWaitMs);
    }),
  ]).finally(() => clearTimeout(timer));
}
export function DirectCursorPlayer({
  url,
  provider,
  restart,
  recovery,
  onStart,
  media,
  client,
  episode,
  back,
}: WebPlayerProps) {
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [openWebOnly, setOpenWebOnly] = useState(false);
  const webOnly = recovery?.webOnly || openWebOnly;
  useEffect(() => {
    let active = true;
    setError("");
    rememberPlayerDetails(media, episode);
    const request = new AbortController();
    const launchId = createLaunchId();
    void (async () => {
      // Only the VidSrc open carries a card; Cinezo has no provider Next, so it
      // must not wait on a season lookup it will discard.
      const providerNext = new URL(url).host === "vidsrc.buzz";
      // Season lists come from the cache the details flow already filled.
      const following =
        episode === undefined ? null : nextSeasonNumber(media, episode.season);
      const currentSeason = episode
        ? queryClient.getQueryData<Episode[]>(
            catalogKeys.season(client, media, episode.season),
          )
        : undefined;
      // Cross-season Next needs that season's episode list. Fetch it only when
      // the current season has no following episode, and never block the
      // launch for long: a slow or offline catalog yields no target.
      const sameSeasonFollows =
        episode !== undefined &&
        currentSeason?.some((item) => item.number > episode.number);
      const nextSeason =
        providerNext &&
        episode &&
        currentSeason &&
        following !== null &&
        !sameSeasonFollows
          ? await withTimeout(
              queryClient.fetchQuery(seasonQuery(client, media, following)),
            ).catch(() => undefined)
          : undefined;
      const next = providerNext
        ? airedNextEpisode({
            media,
            episode,
            currentSeason,
            nextSeason,
          })
        : null;
      if (!active || request.signal.aborted) return;
      postNativeMessage(providerContextMessage(launchId, media, episode, next));
      // Recovery carries the exact confirmed position. The normal start
      // policy can reset progress for a title that is near its end.
      await (recovery
        ? undefined
        : onStart?.(media, episode, provider, restart));
      if (!active || request.signal.aborted) return;
      const launchUrl = new URL(url);
      if (
        !webOnly &&
        (provider === "vidsrc" ||
          provider === "vidlink" ||
          provider === "vidy") &&
        rememberStreamTarget(
          media,
          episode,
          restart,
          launchId,
          provider,
          recovery?.position,
        )
      )
        launchUrl.searchParams.set("nativeStream", "1");
      await launchCursorPlayer(launchUrl.href, {
        signal: request.signal,
        launchId,
      });
    })().catch((reason: unknown) => {
      if (active && !request.signal.aborted)
        setError(messageOf(reason, "The player could not open."));
    });
    return () => {
      active = false;
      request.abort();
    };
  }, [
    url,
    media,
    client,
    episode,
    attempt,
    queryClient,
    onStart,
    provider,
    restart,
    recovery,
    webOnly,
  ]);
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
        {error && recovery && !webOnly && (
          <Button
            id="cursor-open-provider"
            onClick={() => setOpenWebOnly(true)}
          >
            Open {providerNames[provider]}
          </Button>
        )}
      </div>
    </main>
  );
}
