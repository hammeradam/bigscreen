import { useEffect, useState } from "react";
import type {
  Episode,
  Media,
  Preferences,
  Progress,
  Source,
} from "../../types";
import { useVideoPlayback } from "./useVideoPlayback";
import { usePlayerChrome } from "./usePlayerChrome";
import { useNextEpisode } from "./useNextEpisode";
import { PlayerControls } from "./PlayerControls";
import { PlayerModals } from "./PlayerModals";
export function Player({
  media,
  episode,
  source,
  restart,
  preferences,
  initialProgress,
  back,
  edit,
  report,
  onProgress,
  next,
  onNext,
}: {
  media: Media;
  episode?: Episode;
  source: Source;
  restart: boolean;
  preferences: Preferences;
  initialProgress?: Progress;
  back: () => void;
  edit: () => void;
  report: (m: string) => void;
  onProgress: (p: Progress) => void;
  next?: Episode;
  onNext: () => void;
}) {
  const playback = useVideoPlayback({
    media,
    episode,
    restart,
    initialProgress,
    onProgress,
    report,
  });
  const { surface, controlsVisible, revealControls } = usePlayerChrome({
    playing: playback.playing,
    buffering: playback.buffering,
    error: playback.error,
    ended: playback.ended,
  });
  const { countdown, cancelledNext, setCancelledNext, reset } = useNextEpisode({
    ended: playback.ended,
    next,
    autoplay: preferences.autoplay,
    onNext,
  });
  const [subtitles, setSubtitles] = useState(preferences.subtitles);
  useEffect(() => {
    const tracks = playback.video.current?.textTracks;
    if (tracks)
      for (let i = 0; i < tracks.length; i++)
        tracks[i].mode = subtitles ? "showing" : "hidden";
  }, [subtitles, playback.video]);
  const retry = () => {
    playback.setError("");
    playback.setBuffering(true);
    playback.video.current?.load();
  };
  const replay = () => {
    playback.setEnded(false);
    reset();
    if (playback.video.current) {
      playback.video.current.currentTime = 0;
      playback.toggle();
    }
  };
  const toggleMute = () => {
    const value = !playback.muted;
    playback.setMuted(value);
    if (playback.video.current) playback.video.current.muted = value;
  };
  return (
    <main
      ref={surface}
      tabIndex={-1}
      data-focus={controlsVisible ? undefined : "player-surface"}
      aria-label="Video player"
      className={`player-page ${controlsVisible ? "" : "controls-hidden"}`}
      onPointerMove={revealControls}
      onPointerDownCapture={revealControls}
    >
      <video
        ref={playback.video}
        src={source.url}
        crossOrigin="anonymous"
        {...playback.videoProps}
        onSeeking={revealControls}
        onVolumeChange={() => {
          playback.videoProps.onVolumeChange();
          revealControls();
        }}
        onPlaying={() => {
          revealControls();
          playback.videoProps.onPlaying();
        }}
        onPause={() => {
          revealControls();
          playback.videoProps.onPause();
        }}
      >
        {source.subtitleUrl && (
          <track
            kind="subtitles"
            src={source.subtitleUrl}
            srcLang="en"
            label="External subtitles"
            default={preferences.subtitles}
            onLoad={() => {
              const track = playback.video.current?.textTracks[0];
              if (track) track.mode = subtitles ? "showing" : "hidden";
            }}
          />
        )}
      </video>
      <PlayerControls
        media={media}
        episode={episode}
        source={source}
        playing={playback.playing}
        muted={playback.muted}
        time={playback.time}
        duration={playback.duration}
        buffering={playback.buffering}
        error={playback.error}
        subtitles={subtitles}
        back={back}
        edit={edit}
        seek={playback.seek}
        toggle={playback.toggle}
        onToggleSubtitles={() => setSubtitles(!subtitles)}
        onToggleMute={toggleMute}
      />
      <PlayerModals
        error={playback.error}
        ended={playback.ended}
        next={next}
        cancelledNext={cancelledNext}
        autoplay={preferences.autoplay}
        countdown={countdown}
        media={media}
        episode={episode}
        back={back}
        edit={edit}
        retry={retry}
        onNext={onNext}
        onStay={() => setCancelledNext(true)}
        onReplay={replay}
      />
    </main>
  );
}
