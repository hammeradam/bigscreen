import { observeStreamDiagnostics } from "../../lib/playbackDiagnostics";
import { postNativeMessage } from "../../platform/nativeBridge";
import { useStreamPlayback } from "./useStreamPlayback";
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
import { useCapturedSubtitles } from "./useCapturedSubtitles";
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
  const captured = Boolean(source.playlist || source.dash || source.hls);
  const playback = useVideoPlayback({
    media,
    episode,
    restart,
    initialProgress,
    onProgress,
    progressProvider: captured
      ? (source.captureProvider ?? "vidsrc")
      : undefined,
    report,
  });
  const retryStream = useStreamPlayback(
    playback.video,
    source.playlist,
    playback.setError,
    source.streamVariants,
    source.dash,
    source.hls,
  );
  useEffect(() => {
    if (!captured || !source.streamId || !playback.video.current) return;
    return observeStreamDiagnostics(
      playback.video.current,
      source.streamId,
      () => playback.error,
    );
  }, [captured, source.streamId, playback.video, playback.error]);
  useEffect(() => {
    if (captured && (playback.playing || playback.error))
      postNativeMessage({
        kind: "stream-player-ready",
        launchId: source.streamId,
      });
  }, [captured, source.streamId, playback.playing, playback.error]);
  useEffect(
    () => () => {
      if (captured) {
        postNativeMessage({
          kind: "stream-player-ready",
          launchId: source.streamId,
        });
        postNativeMessage({
          kind: "stream-release",
          launchId: source.streamId,
        });
      }
    },
    [captured, source.streamId],
  );
  const [subtitleMenuOpen, setSubtitleMenuOpen] = useState(false);
  const { surface, controlsVisible, revealControls } = usePlayerChrome({
    menuOpen: subtitleMenuOpen,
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
  const [subtitles, setSubtitles] = useState(
    captured ? false : preferences.subtitles,
  );
  const capturedSubtitle = useCapturedSubtitles(source, report);
  useEffect(() => {
    const tracks = playback.video.current?.textTracks;
    if (tracks)
      for (let i = 0; i < tracks.length; i++)
        tracks[i].mode = subtitles ? "showing" : "hidden";
  }, [subtitles, playback.video]);
  const toggleSubtitles = () => {
    if (captured && source.subtitleLabels?.length) setSubtitleMenuOpen(true);
    else setSubtitles((value) => !value);
  };
  const chooseSubtitle = (label: string | null) => {
    setSubtitles(!!label);
    capturedSubtitle.claim(label);
    setSubtitleMenuOpen(false);
  };
  const retry = () => {
    playback.resetResume();
    playback.setError("");
    playback.setBuffering(true);
    if (captured) retryStream();
    else playback.video.current?.load();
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
        src={captured ? undefined : source.url}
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
        {capturedSubtitle.vttUrl && (
          <track
            kind="subtitles"
            src={capturedSubtitle.vttUrl}
            key={capturedSubtitle.vttUrl}
            srcLang="en"
            label={capturedSubtitle.selected ?? "Captured subtitles"}
            default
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
        buffered={playback.buffered}
        buffering={playback.buffering}
        error={playback.error}
        subtitles={subtitles}
        capturedSubtitles={source.subtitleLabels}
        back={back}
        edit={edit}
        getSeekTime={() => playback.video.current?.currentTime ?? playback.time}
        onSeekActivity={revealControls}
        seekTo={(target) => {
          const video = playback.video.current;
          if (video)
            video.currentTime = Math.max(
              0,
              Math.min(video.duration - 0.1, target),
            );
        }}
        seek={(delta) => {
          revealControls();
          playback.seek(delta);
        }}
        toggle={playback.toggle}
        onToggleSubtitles={toggleSubtitles}
        onOpenSubtitles={() => setSubtitleMenuOpen(true)}
        onToggleMute={toggleMute}
      />
      <PlayerModals
        stream={captured}
        streamProvider={source.captureProvider}
        error={playback.error}
        ended={playback.ended}
        next={next}
        cancelledNext={cancelledNext}
        autoplay={preferences.autoplay}
        countdown={countdown}
        media={media}
        episode={episode}
        subtitleLabels={source.subtitleLabels}
        subtitleSelection={capturedSubtitle.selected}
        subtitleMenuOpen={subtitleMenuOpen}
        onChooseSubtitle={chooseSubtitle}
        onCloseSubtitles={() => setSubtitleMenuOpen(false)}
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
