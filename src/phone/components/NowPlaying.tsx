import type { DirectStatus, NowPlaying } from "../../platform/directProtocol";
import { describeTime } from "../core/playback";
import { Poster } from "./Poster";

export function NowPlayingCard({
  nowPlaying,
  playback,
  seekValue,
  seekMax,
  disabled,
  onNext,
}: {
  nowPlaying: NowPlaying | null;
  playback: DirectStatus["playback"];
  seekValue: number;
  seekMax: number;
  disabled: boolean;
  onNext: () => void;
}) {
  if (!nowPlaying) return null;
  return (
    <section id="now-playing">
      {nowPlaying.poster && (
        <Poster src={nowPlaying.poster} className="now-playing-poster" />
      )}
      <div>
        <h3>{nowPlaying.title}</h3>
        {nowPlaying.type === "tv" && (
          <p>
            S{nowPlaying.season} · E{nowPlaying.episode}
            {nowPlaying.episodeTitle ? ` · ${nowPlaying.episodeTitle}` : ""}
          </p>
        )}
        {playback && seekMax > 0 && (
          <div
            className="now-playing-progress"
            role="progressbar"
            aria-label="Playback progress"
            aria-valuemin={0}
            aria-valuemax={seekMax}
            aria-valuenow={seekValue}
            aria-valuetext={`${describeTime(seekValue)} of ${describeTime(seekMax)}`}
          >
            <span
              style={{
                width: `${Math.min(100, (seekValue / seekMax) * 100)}%`,
              }}
            />
          </div>
        )}
        {nowPlaying.hasNext && !disabled && (
          <button data-command="next" onClick={onNext}>
            Next episode
          </button>
        )}
      </div>
    </section>
  );
}
