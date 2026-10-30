import { useEffect, useState } from "react";
import { ArrowLeft, BookmarkPlus, Check, Star, Clock } from "lucide-react";
import type { Media, Episode, Progress } from "../types";
import { mediaKey, playbackKey } from "../types";
import { isWatched, latestProgress } from "../lib/progress";
import { CatalogClient, image } from "../lib/tmdb";
import { Artwork, Button, Card, Empty, Loading, PlayIcon, Shelf } from "./UI";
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
}) {
  const [details, setDetails] = useState(media);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const latest = latestProgress(media, progress);
  const [season, setSeason] = useState(
    initialSeason || latest?.episode?.season || 1,
  );
  const [continuation, setContinuation] = useState<Episode>();
  const [continuationBusy, setContinuationBusy] = useState(media.type === "tv");
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [episodeBusy, setEpisodeBusy] = useState(false);
  const [episodeError, setEpisodeError] = useState("");
  useEffect(() => {
    let active = true;
    setBusy(true);
    client
      .details(media)
      .then((d) => {
        if (active) {
          setDetails(d);
          setError("");
          setSeason(
            initialSeason ||
              latest?.episode?.season ||
              d.seasons?.[0]?.number ||
              1,
          );
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [client, media, initialSeason, attempt]);
  useEffect(() => {
    if (media.type !== "tv") return;
    let active = true;
    setEpisodeBusy(true);
    client
      .episodes(media, season)
      .then((e) => {
        if (active) {
          setEpisodes(e);
          setEpisodeError("");
        }
      })
      .catch((e) => {
        if (active) setEpisodeError(e.message);
      })
      .finally(() => {
        if (active) setEpisodeBusy(false);
      });
    return () => {
      active = false;
    };
  }, [client, media, season, attempt]);
  useEffect(() => {
    if (media.type !== "tv" || busy) return;
    let active = true;
    setContinuationBusy(true);
    void (async () => {
      if (latest?.episode && !isWatched(latest)) return latest.episode;
      const seasons = details.seasons || [{ number: 1 }];
      for (const candidate of seasons) {
        if (latest?.episode && candidate.number < latest.episode.season)
          continue;
        const list = await client.episodes(media, candidate.number);
        const next = list.find(
          (episode) =>
            (!latest?.episode ||
              candidate.number > latest.episode.season ||
              episode.number > latest.episode.number) &&
            !progress.some(
              (entry) =>
                entry.key === playbackKey(media, episode) && isWatched(entry),
            ) &&
            (!episode.airDate ||
              episode.airDate <= new Date().toISOString().slice(0, 10)),
        );
        if (next) return next;
      }
      return undefined;
    })()
      .then((next) => {
        if (active) setContinuation(next);
      })
      .catch(() => {
        if (active) setContinuation(undefined);
      })
      .finally(() => {
        if (active) setContinuationBusy(false);
      });
    return () => {
      active = false;
    };
  }, [client, media, busy, details.seasons, latest, progress]);
  const isSaved = saved.has(mediaKey(media));
  return (
    <main className="details-page scroll-page">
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
          <h1>{details.title}</h1>
          <div className="metadata">
            <span>{details.year}</span>
            <span>{details.genres.slice(0, 2).join(" · ")}</span>
            {details.runtime && (
              <span>
                <Clock size={20} /> {Math.floor(details.runtime / 60)}h{" "}
                {details.runtime % 60}m
              </span>
            )}
            {details.certification && (
              <span className="badge">{details.certification}</span>
            )}
          </div>
          {!!details.rating && (
            <div className="rating">
              <Star size={22} fill="currentColor" />
              <strong>{details.rating.toFixed(1)}</strong>
              <span>/10 on TMDB</span>
              {details.votes ? (
                <span>({details.votes.toLocaleString()} votes)</span>
              ) : null}
            </div>
          )}
          <p className="synopsis">
            {details.overview ||
              "A synopsis is not available for this title yet."}
          </p>
          <div className="actions">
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
                    : "No next episode available"
                : latest && !isWatched(latest) && !external
                  ? "Resume"
                  : "Play"}
            </Button>
            <Button id="details-save" onClick={() => toggle(details)}>
              {isSaved ? <Check /> : <BookmarkPlus />}
              {isSaved ? "In My List" : "My List"}
            </Button>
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
            {latest && (
              <Button
                id="details-restart"
                onClick={() => options(details, latest.episode)}
              >
                Playback options
              </Button>
            )}
          </div>
          <div className="credit-grid">
            {details.director && (
              <div>
                <span>Director</span>
                <p>{details.director}</p>
              </div>
            )}
            {!!details.cast?.length && (
              <div>
                <span>Starring</span>
                <p>{details.cast.join(", ")}</p>
              </div>
            )}
          </div>
          {busy && <span className="muted">Loading title details…</span>}
          {error && (
            <div className="inline-error">
              {error}
              <Button
                id="details-retry"
                onClick={() => setAttempt(attempt + 1)}
              >
                Try again
              </Button>
            </div>
          )}
        </section>
        {details.type === "tv" && (
          <section className="episodes">
            <div className="section-heading">
              <h2>Episodes</h2>
              <div className="season-switch">
                {(
                  details.seasons || [
                    { number: 1, name: "Season 1", episodes: 0 },
                  ]
                ).map((s) => (
                  <Button
                    key={s.number}
                    id={`season-${s.number}`}
                    className={season === s.number ? "selected" : ""}
                    onClick={() => setSeason(s.number)}
                  >
                    {s.name}
                  </Button>
                ))}
              </div>
            </div>
            {episodeBusy ? (
              <Loading />
            ) : episodeError ? (
              <Empty
                title="Episodes couldn’t load"
                action={
                  <Button
                    id="episode-retry"
                    onClick={() => setAttempt(attempt + 1)}
                  >
                    Try again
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
                  return (
                    <div key={episode.id} className="episode-item">
                      <button
                        className="episode-card"
                        data-focus={`episode-${episode.number}`}
                        key={episode.id}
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
                          {p && (
                            <div className="card-progress">
                              <i
                                style={{
                                  width: `${isWatched(p) ? 100 : Math.min(100, (p.seconds / (p.duration || 1)) * 100)}%`,
                                }}
                              />
                            </div>
                          )}
                        </div>
                        <strong>{episode.title}</strong>
                        <span className="muted">
                          {episode.runtime
                            ? `${episode.runtime} min`
                            : "Runtime unavailable"}
                        </span>
                      </button>
                      <Button
                        id={`watched-${episode.season}-${episode.number}`}
                        onClick={() => void markWatched(details, episode)}
                      >
                        {p && isWatched(p)
                          ? "Watched · Mark unwatched"
                          : "Mark as watched"}
                      </Button>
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
        {!!details.recommendations?.length && (
          <Shelf title="More like this" subtitle="From TMDB">
            {details.recommendations.map((m) => (
              <Card
                key={mediaKey(m)}
                media={m}
                id={`similar-${mediaKey(m)}`}
                open={() => open(m)}
                saved={saved.has(mediaKey(m))}
              />
            ))}
          </Shelf>
        )}
      </div>
    </main>
  );
}
