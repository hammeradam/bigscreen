import type { DirectStatus, NowPlaying } from "../../platform/directProtocol";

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
        <img src={nowPlaying.poster} alt="" loading="lazy" />
      )}
      <div>
        <h3>{nowPlaying.title}</h3>
        {nowPlaying.type === "tv" && (
          <p>
            S{nowPlaying.season} · E{nowPlaying.episode}
            {nowPlaying.episodeTitle ? ` · ${nowPlaying.episodeTitle}` : ""}
          </p>
        )}
        {playback && (
          <div
            className="now-playing-progress"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={seekMax}
            aria-valuenow={seekValue}
          >
            <span
              style={{
                width: `${seekMax > 0 ? Math.min(100, (seekValue / seekMax) * 100) : 0}%`,
              }}
            />
          </div>
        )}
        {nowPlaying.hasNext && (
          <button data-command="next" disabled={disabled} onClick={onNext}>
            Next episode
          </button>
        )}
      </div>
    </section>
  );
}
