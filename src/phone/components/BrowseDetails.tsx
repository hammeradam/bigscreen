import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  catalogMessage,
  seasonEpisodes,
  titleDetails,
  type CatalogDetails,
  type CatalogSummary,
  type EpisodeSummary,
} from "../core/catalog";
import { defaultEpisode, latestMark } from "../core/continue";
import { Poster } from "./Poster";
import type { RemoteActions } from "../useRemote";

export function BrowseDetails({
  summary,
  mode,
  command,
  onBack,
}: {
  summary: CatalogSummary;
  mode: string;
  command: RemoteActions["command"];
  onBack: () => void;
}) {
  const [details, setDetails] = useState<CatalogDetails | null>(null);
  const [season, setSeason] = useState(1);
  const [episodes, setEpisodes] = useState<EpisodeSummary[]>([]);
  const [selected, setSelected] = useState<EpisodeSummary | null>(null);
  const [message, setMessage] = useState("");
  const [seasonMessage, setSeasonMessage] = useState("");
  const [detailAttempt, setDetailAttempt] = useState(0);
  const [seasonAttempt, setSeasonAttempt] = useState(0);
  const [seasonLoading, setSeasonLoading] = useState(false);
  const seasonField = useRef<HTMLSelectElement>(null);
  const advances = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    heading.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    let active = true;
    setDetails(null);
    setMessage("");
    void titleDetails(summary.type, summary.id)
      .then((value) => {
        if (!active) return;
        setDetails(value);
        advances.current = 0;
        setSeason(latestMark(summary.id, value.progress)?.season ?? 1);
      })
      .catch((error: unknown) => {
        if (active) setMessage(catalogMessage(error));
      });
    return () => {
      active = false;
    };
  }, [summary, detailAttempt]);

  useEffect(() => {
    if (!details || summary.type !== "tv") return;
    let active = true;
    setSeasonMessage("");
    setSeasonLoading(true);
    setEpisodes([]);
    setSelected(null);
    void seasonEpisodes("tv", summary.id, season)
      .then((list) => {
        if (!active) return;
        setEpisodes(list);
        const pick = defaultEpisode(summary.id, season, list, details.progress);
        if (pick) {
          setSelected(pick);
          return;
        }
        const next = details.seasons?.find((item) => item.number > season);
        if (next && advances.current < 3) {
          advances.current++;
          setSeason(next.number);
        }
      })
      .catch((error: unknown) => {
        if (active) setSeasonMessage(catalogMessage(error));
      })
      .finally(() => {
        if (active) setSeasonLoading(false);
      });
    return () => {
      active = false;
    };
  }, [details, season, summary, seasonAttempt]);

  const latest = details ? latestMark(summary.id, details.progress) : null;
  const continuing =
    latest != null &&
    selected != null &&
    latest.season === selected.season &&
    latest.number === selected.number &&
    !latest.watched;
  const playLabel =
    summary.type === "tv" && selected
      ? `${continuing ? "Continue" : "Play"} S${selected.season}E${selected.number}`
      : "Play on TV";
  const [casting, setCasting] = useState(false);
  const [castMessage, setCastMessage] = useState("");
  const cast = async (action: "play" | "open") => {
    if (casting) return;
    setCasting(true);
    setCastMessage("");
    const sent = await command({
      type: "cast",
      action,
      titleType: summary.type,
      titleId: summary.id,
      ...(summary.type === "tv"
        ? {
            season: selected?.season ?? season,
            ...(action === "play" && selected
              ? { episode: selected.number }
              : {}),
          }
        : {}),
    });
    setCasting(false);
    setCastMessage(
      sent
        ? action === "play"
          ? "Starting on TV…"
          : "Opening on TV…"
        : "The cast was not sent. Check the connection.",
    );
  };

  return (
    <section id="browse" aria-label={`${summary.title} details`}>
      <button className="wide subtle" onClick={onBack}>
        Back to results
      </button>
      {summary.type === "tv" && details && (
        <button
          disabled={mode !== "app"}
          onClick={async () => {
            const sent = await command({
              type: "show",
              action: details.following ? "unfollow" : "follow",
              titleType: "tv",
              titleId: summary.id,
            });
            if (sent) {
              setCastMessage("Updating following on TV…");
              setTimeout(() => setDetailAttempt((value) => value + 1), 500);
            } else setCastMessage("Could not update following. Try again.");
          }}
        >
          {details.following ? "Unfollow show" : "Follow show"}
        </button>
      )}
      <div
        className={`browse-detail-heading ${summary.poster ? "has-poster" : ""}`}
      >
        {summary.poster && (
          <Poster src={summary.poster} className="browse-poster" eager />
        )}
        <div>
          <span className="eyebrow">
            {summary.type === "tv" ? "SERIES" : "MOVIE"}
          </span>
          <h2 ref={heading} tabIndex={-1}>
            {summary.title}
          </h2>
          <p className="browse-meta">
            {summary.year ? `${summary.year} · ` : ""}
            {summary.type === "tv" ? "TV show" : "Movie"}
            {details?.runtime ? ` · ${details.runtime} min` : ""}
            {summary.rating ? ` · ${summary.rating.toFixed(1)} / 10` : ""}
          </p>
        </div>
      </div>
      {!details && !message && (
        <p className="browse-loading details-loading" role="status">
          <span className="phone-spinner" aria-hidden="true" /> Loading title
          details…
        </p>
      )}
      {message && (
        <div className="browse-feedback">
          <p className="browse-error" role="status">
            {message}
          </p>
          <button
            className="wide"
            onClick={() => {
              heading.current?.focus({ preventScroll: true });
              setDetailAttempt((value) => value + 1);
            }}
          >
            Retry title details
          </button>
        </div>
      )}
      {details?.overview && <p>{details.overview}</p>}
      {details?.genres?.length ? <p>{details.genres.join(" · ")}</p> : null}
      {summary.type === "tv" && details?.seasons?.length ? (
        <>
          <label htmlFor="browse-season">Season</label>
          <select
            id="browse-season"
            ref={seasonField}
            value={season}
            onChange={(event) => {
              advances.current = 3;
              setSeason(Number(event.target.value));
            }}
          >
            {details.seasons.map((item) => (
              <option key={item.number} value={item.number}>
                {item.name}
              </option>
            ))}
          </select>
          {seasonLoading && (
            <p className="browse-loading details-loading" role="status">
              <span className="phone-spinner" aria-hidden="true" /> Loading
              episodes…
            </p>
          )}
          {seasonMessage && (
            <div className="browse-feedback">
              <p className="browse-error" role="status">
                {seasonMessage}
              </p>
              <button
                className="wide"
                onClick={() => {
                  seasonField.current?.focus({ preventScroll: true });
                  setSeasonAttempt((value) => value + 1);
                }}
              >
                Retry episodes
              </button>
            </div>
          )}
          {!seasonLoading && !seasonMessage && episodes.length === 0 && (
            <p className="browse-empty-season" role="status">
              No episodes in this season. Choose another season or open the
              title on TV.
            </p>
          )}
          <ul className="episodes">
            {episodes.map((episode) => {
              const watched = Boolean(
                details.progress[
                  `tv:${summary.id}:${episode.season}:${episode.number}`
                ]?.watched,
              );
              return (
                <li key={episode.number}>
                  <button
                    className="episode"
                    aria-pressed={selected?.number === episode.number}
                    onClick={() => setSelected(episode)}
                  >
                    <span>
                      E{episode.number} · {episode.title}
                    </span>
                    {watched && <span className="watched">Watched</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
      {summary.type === "tv" && selected && details && (
        <button
          disabled={mode !== "app"}
          onClick={async () => {
            const watched =
              details.progress[
                `tv:${summary.id}:${selected.season}:${selected.number}`
              ]?.watched ?? false;
            const sent = await command({
              type: "show",
              action: watched ? "unwatched" : "watched",
              titleType: "tv",
              titleId: summary.id,
              season: selected.season,
              episode: selected.number,
            });
            if (sent) {
              setCastMessage("Updating episode on TV…");
              setTimeout(() => setDetailAttempt((value) => value + 1), 500);
            } else setCastMessage("Could not update episode. Try again.");
          }}
        >
          {details.progress[
            `tv:${summary.id}:${selected.season}:${selected.number}`
          ]?.watched
            ? "Mark episode unwatched"
            : "Mark episode watched"}
        </button>
      )}
      {castMessage && (
        <p role="status" className="browse-status">
          {castMessage}
        </p>
      )}
      <div className="row">
        <button
          className="wide primary"
          disabled={casting || (summary.type === "tv" && !selected)}
          onClick={() => void cast("play")}
        >
          {playLabel}
        </button>
      </div>
      <div className="row">
        <button
          className="wide"
          disabled={casting}
          onClick={() => void cast("open")}
        >
          Open on TV
        </button>
      </div>
    </section>
  );
}
