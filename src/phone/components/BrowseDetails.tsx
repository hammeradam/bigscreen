import { useEffect, useRef, useState } from "react";
import {
  catalogMessage,
  seasonEpisodes,
  titleDetails,
  type CatalogDetails,
  type CatalogSummary,
  type EpisodeSummary,
} from "../core/catalog";
import { defaultEpisode, latestMark } from "../core/continue";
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
  const advances = useRef(0);
  const provider = mode === "provider";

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
  }, [summary]);

  useEffect(() => {
    if (!details || summary.type !== "tv") return;
    let active = true;
    setSeasonMessage("");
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
      });
    return () => {
      active = false;
    };
  }, [details, season, summary]);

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
    if (provider || casting) return;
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
      {summary.poster && (
        <img className="browse-poster" src={summary.poster} alt="" />
      )}
      <h2>{summary.title}</h2>
      <p>
        {summary.year ? `${summary.year} · ` : ""}
        {summary.type === "tv" ? "TV show" : "Movie"}
        {details?.runtime ? ` · ${details.runtime} min` : ""}
        {summary.rating ? ` · ${summary.rating.toFixed(1)}` : ""}
      </p>
      {message && (
        <p className="browse-error" role="status">
          {message}
        </p>
      )}
      {details?.overview && <p>{details.overview}</p>}
      {details?.genres?.length ? <p>{details.genres.join(" · ")}</p> : null}
      {summary.type === "tv" && details?.seasons?.length ? (
        <>
          <label htmlFor="browse-season">Season</label>
          <select
            id="browse-season"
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
          {seasonMessage && (
            <p className="browse-error" role="status">
              {seasonMessage}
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
      {provider && (
        <p className="browse-error">Return to CineSphere on the TV first.</p>
      )}
      {castMessage && (
        <p role="status" className="browse-status">
          {castMessage}
        </p>
      )}
      <div className="row">
        <button
          className="wide"
          disabled={provider || casting || (summary.type === "tv" && !selected)}
          onClick={() => void cast("play")}
        >
          {playLabel}
        </button>
      </div>
      <div className="row">
        <button
          className="wide"
          disabled={provider || casting}
          onClick={() => void cast("open")}
        >
          Open on TV
        </button>
      </div>
    </section>
  );
}
