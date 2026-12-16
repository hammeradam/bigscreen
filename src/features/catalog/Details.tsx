import { CatalogSkeleton } from "../../components/CatalogSkeleton";
import { useArtworkColor } from "../../components/useArtworkColor";
import { CollectionShelf } from "./CollectionShelf";
import { CastShowcase } from "./CastShowcase";
import { MediaTitle } from "../../components/MediaTitle";
import { episodeHistoryQuery } from "../shows/historyQueries";
import { ShowSeasonActions } from "../shows/ShowSeasonActions";
import { ShowTracking } from "../shows/ShowTracking";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { detailsQuery, seasonQuery } from "./queries";
import { useSeriesContinuation } from "./useSeriesContinuation";
import {
  ArrowLeft,
  BookmarkPlus,
  Check,
  Star,
  Clock,
  ListVideo,
} from "lucide-react";
import type { Media, Episode, Progress } from "../../types";
import { mediaKey, playbackKey } from "../../types";
import { isWatched, latestProgress } from "../../lib/progress";
import { CatalogClient, image } from "../../lib/tmdb";
import { formatRuntime } from "../../lib/media";
import { focusById } from "../../lib/remote";
import {
  Artwork,
  Button,
  Card,
  Empty,
  PlayIcon,
  Shelf,
} from "../../components/UI";
export function Details({
  media,
  initialSeason,
  client,
  back,
  open,
  play,
  options,
  saved,
  toggle,
  progress,
  external,
  markWatched,
  onSeasonChange,
}: {
  media: Media;
  initialSeason?: number;
  client: CatalogClient;
  back: () => void;
  open: (m: Media) => void;
  play: (m: Media, e?: Episode) => void;
  options: (m: Media, e?: Episode) => void;
  saved: Set<string>;
  toggle: (m: Media) => void;
  progress: Progress[];
  external?: boolean;
  markWatched: (media: Media, episode?: Episode) => Promise<void>;
  onSeasonChange?: (season: number) => void;
}) {
  const historyResult = useQuery({
    ...episodeHistoryQuery(),
    enabled: media.type === "tv",
  });
  const detailResult = useQuery(detailsQuery(client, media));
  const details = detailResult.data ?? media;
  const artworkStyle = useArtworkColor(details.backdrop || details.poster);
  const busy = detailResult.isPending;
  const error = detailResult.error?.message ?? "";
  const latest = latestProgress(media, progress);
  const [season, setSeason] = useState(
    initialSeason || latest?.episode?.season || 1,
  );
  useEffect(() => {
    if (
      details.seasons?.length &&
      !details.seasons.some((s) => s.number === season)
    )
      setSeason(details.seasons[0].number);
  }, [details.seasons, season]);
  const episodeResult = useQuery({
    ...seasonQuery(client, media, season),
    enabled: media.type === "tv",
  });
  const episodes = episodeResult.data ?? [];
  const episodeBusy = episodeResult.isPending;
  const episodeError = episodeResult.error?.message ?? "";
  const seasons = details.seasons?.length
    ? details.seasons
    : [{ number: 1, name: "Season 1", episodes: 0 }];
  const selectedSeason = seasons.find((s) => s.number === season) ?? seasons[0];
  const seasonFocus = `season-${selectedSeason.number}`;
  const firstEpisode = episodes[0];
  const episodeFocus = episodeError
    ? "episode-retry"
    : firstEpisode
      ? `episode-${firstEpisode.number}`
      : undefined;
  const browseEpisodesFocus =
    episodeError || seasons.length === 1
      ? (episodeFocus ?? seasonFocus)
      : seasonFocus;
  const continuationResult = useSeriesContinuation(
    client,
    details,
    progress,
    !busy,
  );
  const continuation = continuationResult.episode;
  const continuationBusy = continuationResult.busy;
  const continuationError = continuationResult.error;
  const isSaved = saved.has(mediaKey(media));
  const genres = details.genres.filter(Boolean).slice(0, 2).join(" · ");
  return (
    <main
      style={artworkStyle}
      className={`details-page scroll-page ${details.backdrop ? "" : "no-backdrop"}`}
    >
      <div
        className="detail-background"
        style={{
          backgroundImage: `url('${image(details.backdrop, "w1280") || ""}')`,
        }}
      />
      <div className="detail-content">
        <Button id="details-back" className="text-button" onClick={back}>
          <ArrowLeft /> Back
        </Button>
        <section className="detail-hero">
          <div className="eyebrow">
            {details.type === "movie"
              ? "THE MOVIE COLLECTION"
              : "A SERIES WORTH STAYING FOR"}
          </div>
          <MediaTitle client={client} media={details} />
          <div className="detail-facts">
            {details.year ||
            genres ||
            details.runtime ||
            details.certification ? (
              <div className="metadata">
                {details.year && <span>{details.year}</span>}
                {genres && <span>{genres}</span>}
                {!!details.runtime && (
                  <span>
                    <Clock size={20} /> {formatRuntime(details.runtime)}
                  </span>
                )}
                {details.certification && (
                  <span>
                    <span className="badge">{details.certification}</span>
                  </span>
                )}
              </div>
            ) : null}
            {!!details.rating && (
              <div className="rating">
                <Star size={22} fill="currentColor" />
                <strong>{details.rating.toFixed(1)}</strong>
              </div>
            )}
          </div>
          <p className="synopsis">
            {details.overview ||
              "A synopsis is not available for this title yet."}
          </p>
          <div className="actions" data-focus-down="cast-expand">
            <Button
              id="details-play"
              className="primary"
              disabled={
                details.type === "tv" && (continuationBusy || !continuation)
              }
              onClick={() => play(details, continuation)}
            >
              <PlayIcon />
              {details.type === "tv"
                ? continuationBusy
                  ? "Finding next episode…"
                  : continuation
                    ? `${latest ? "Continue" : "Play"} S${continuation.season} · E${continuation.number}`
                    : continuationError
                      ? "Next episode unavailable"
                      : "No next episode available"
                : latest && !isWatched(latest) && !external
                  ? "Resume"
                  : "Play"}
            </Button>
            {details.type === "tv" && (
              <Button
                id="details-episodes"
                aria-controls="series-episodes"
                data-focus-down={browseEpisodesFocus}
                onClick={() => focusById(browseEpisodesFocus)}
              >
                <ListVideo aria-hidden="true" /> Browse episodes
              </Button>
            )}
            <Button id="details-save" onClick={() => toggle(details)}>
              {isSaved ? <Check /> : <BookmarkPlus />}
              {isSaved ? "In My List" : "My List"}
            </Button>
            {details.type === "tv" && (
              <ShowTracking media={details} client={client} />
            )}
            {details.type === "movie" && (
              <Button
                id="details-watched"
                onClick={() => void markWatched(details)}
              >
                {latest && isWatched(latest)
                  ? "Mark unwatched"
                  : "Mark as watched"}
              </Button>
            )}
            {details.type === "tv" && !episodeError && (
              <ShowSeasonActions
                key={`${media.id}:${season}`}
                media={details}
                episodes={episodes}
                seasonName={selectedSeason.name}
              />
            )}
            {latest && (
              <Button
                id="details-restart"
                onClick={() => options(details, latest.episode)}
              >
                Playback options
              </Button>
            )}
          </div>
          {details.type === "tv" && continuationError && !episodeError && (
            <div className="inline-error">
              {continuationError}
              <Button
                id="continuation-retry"
                onClick={continuationResult.retry}
              >
                Retry next episode
              </Button>
            </div>
          )}
          {details.director && (
            <dl className="credit-grid">
              <div>
                <dt>Director</dt>
                <dd>{details.director}</dd>
              </div>
            </dl>
          )}
          {busy && <span className="muted">Loading title details…</span>}
          {error && (
            <div className="inline-error">
              {error}
              <Button
                id="details-retry"
                onClick={() => void detailResult.refetch()}
              >
                Try again
              </Button>
            </div>
          )}
        </section>
        <CastShowcase key={mediaKey(details)} media={details} />
        {details.type === "tv" && (
          <section
            className="episodes"
            id="series-episodes"
            aria-labelledby="episodes-heading"
          >
            <div className="section-heading">
              <h2 id="episodes-heading">Episodes</h2>
              <div className="season-switch" role="group" aria-label="Season">
                {seasons.map((s) => (
                  <Button
                    key={s.number}
                    id={`season-${s.number}`}
                    className={season === s.number ? "selected" : ""}
                    aria-pressed={season === s.number}
                    data-focus-down={
                      episodeFocus ?? (episodeBusy ? seasonFocus : undefined)
                    }
                    onClick={() => {
                      setSeason(s.number);
                      onSeasonChange?.(s.number);
                    }}
                  >
                    {s.name}
                  </Button>
                ))}
              </div>
            </div>
            {episodeBusy ? (
              <CatalogSkeleton layout="episodes" label="Loading episodes…" />
            ) : episodeError ? (
              <Empty
                title="Episodes couldn’t load"
                tone="error"
                action={
                  <Button
                    id="episode-retry"
                    className="primary"
                    onClick={() => {
                      focusById(seasonFocus);
                      void episodeResult.refetch();
                      if (
                        continuationError &&
                        continuationResult.failedSeason !== season
                      )
                        continuationResult.retry();
                    }}
                  >
                    Retry episodes
                  </Button>
                }
              >
                {episodeError}
              </Empty>
            ) : episodes.length ? (
              <div className="episode-track">
                {episodes.map((episode) => {
                  const p = progress.find(
                    (p) => p.key === playbackKey(details, episode),
                  );
                  const watched =
                    historyResult.data?.find(
                      (item) => item.key === playbackKey(details, episode),
                    )?.watched ?? (p ? isWatched(p) : false);
                  const viewingState = watched
                    ? "Watched"
                    : p
                      ? p.duration > 0
                        ? `${Math.max(0, Math.ceil((p.duration - p.seconds) / 60))} min left`
                        : "Resume playback"
                      : "";
                  return (
                    <div key={episode.id} className="episode-item">
                      <button
                        className="episode-card"
                        data-focus={`episode-${episode.number}`}
                        data-focus-up={
                          episode === firstEpisode ? seasonFocus : undefined
                        }
                        aria-label={`${p && !watched ? "Resume" : "Play"} season ${episode.season}, episode ${episode.number}: ${episode.title}`}
                        aria-describedby={`episode-${episode.number}-meta`}
                        onClick={() => play(details, episode)}
                      >
                        <div className="card-art">
                          <Artwork
                            path={episode.still || details.backdrop}
                            alt={episode.title}
                          />
                          <span className="episode-number">
                            {episode.number.toString().padStart(2, "0")}
                          </span>
                          {p && (watched || p.duration > 0) && (
                            <div className="card-progress" aria-hidden="true">
                              <i
                                style={{
                                  width: `${watched ? 100 : Math.max(0, Math.min(100, (p.seconds / p.duration) * 100))}%`,
                                }}
                              />
                            </div>
                          )}
                        </div>
                        <strong>{episode.title}</strong>
                        <span
                          className="episode-meta muted"
                          id={`episode-${episode.number}-meta`}
                        >
                          {episode.runtime
                            ? `${episode.runtime} min`
                            : "Runtime unavailable"}
                          {viewingState && (
                            <>
                              {" · "}
                              <span className="episode-state">
                                {viewingState}
                              </span>
                            </>
                          )}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <Empty title="No episode information yet">
                {client.live
                  ? "Try another season or return later."
                  : "Connect TMDB in Settings for full season and episode information."}
              </Empty>
            )}
          </section>
        )}
        {details.type === "movie" && details.collection && (
          <CollectionShelf
            key={details.collection.id}
            collection={details.collection}
            currentId={details.id}
            client={client}
            open={open}
            saved={saved}
            progress={progress}
          />
        )}
        {!!details.recommendations?.length && (
          <Shelf title="More like this">
            {details.recommendations.map((m) => (
              <Card
                key={mediaKey(m)}
                media={m}
                id={`similar-${mediaKey(m)}`}
                open={() => open(m)}
                saved={saved.has(mediaKey(m))}
                client={client}
              />
            ))}
          </Shelf>
        )}
      </div>
    </main>
  );
}
