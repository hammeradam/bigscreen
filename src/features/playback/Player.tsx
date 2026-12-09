import { PlaybackOptions } from "./PlaybackOptions";
import { isDirectHost } from "../../platform/runtime";
import { EpisodeMenu } from "./EpisodeMenu";
import type { CatalogClient } from "../../lib/tmdb";
import type { CaptureProvider, WebProvider } from "../../lib/providers";
import { useSubtitleSession } from "./useSubtitleSession";
import { AudioMenu } from "./AudioMenu";
import { introAt, introToSkip } from "../../lib/introSegments";
import { focusById } from "../../lib/remote";
import { useEpisodeSegments } from "./useIntroSegments";
import { SkipIntroButton } from "./SkipIntroButton";
import { observeStreamDiagnostics } from "../../lib/playbackDiagnostics";
import { postNativeMessage } from "../../platform/nativeBridge";
import { useStreamPlayback } from "./useStreamPlayback";
import { useEffect, useRef, useState } from "react";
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
  resumeAt,
  failedSources,
  client,
  onEpisode,
  recoverExpired,
  back,
  edit,
  switchProvider,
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
  switchProvider: (
    provider: WebProvider,
    position: number,
    failed?: boolean,
  ) => void;
  failedSources?: CaptureProvider[];
  client: CatalogClient;
  onEpisode: (episode: Episode) => void;
  resumeAt?: number;
  recoverExpired: (position: number) => void;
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
    resumeAt,
    onProgress,
    progressProvider: captured
      ? (source.captureProvider ?? "vidsrc")
      : undefined,
    report,
  });
  const [activeHeight, setActiveHeight] = useState(0);
  const videoRef = playback.video;
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const update = () => setActiveHeight(video.videoHeight);
    update();
    video.addEventListener("resize", update);
    video.addEventListener("loadedmetadata", update);
    video.addEventListener("emptied", update);
    return () => {
      video.removeEventListener("resize", update);
      video.removeEventListener("loadedmetadata", update);
      video.removeEventListener("emptied", update);
    };
  }, [videoRef]);
  const [expiredPosition, setExpiredPosition] = useState<number>();
  const stream = useStreamPlayback(
    playback.video,
    source.playlist,
    playback.setError,
    source.streamVariants,
    source.dash,
    source.hls,
    report,
    () => {
      const position = playback.getRecoveryPosition();
      if (resumeAt === undefined) recoverExpired(position);
      else {
        setExpiredPosition(position);
        playback.setError("This stream has expired.");
      }
    },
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
  const segments = useEpisodeSegments(media, episode, playback.duration);
  const introSegments = segments.intro;
  const activeIntro = introAt(introSegments, playback.time);
  const availableIntro = introToSkip(introSegments, playback.time);
  const introKey = availableIntro
    ? `${availableIntro.start}-${availableIntro.end}`
    : undefined;
  const [dismissedIntros, setDismissedIntros] = useState<Set<string>>(
    () => new Set(),
  );
  const activeCredits = introAt(segments.credits, playback.time);
  const focusedCredits = useRef<number>();
  const [skipFocused, setSkipFocused] = useState(false);
  const [subtitleMenuOpen, setSubtitleMenuOpen] = useState(false);
  const [episodeMenuOpen, setEpisodeMenuOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  useEffect(() => {
    if (playback.error || playback.ended) {
      setOptionsOpen(false);
      setEpisodeMenuOpen(false);
    }
    if (stream.audioTracks.length < 2 || playback.error || playback.ended)
      setAudioMenuOpen(false);
  }, [stream.audioTracks.length, playback.error, playback.ended]);
  const creditsVisible =
    !!episode &&
    !!next &&
    !!activeCredits &&
    !subtitleMenuOpen &&
    !audioMenuOpen &&
    !optionsOpen &&
    !episodeMenuOpen &&
    !playback.buffering &&
    !playback.error &&
    !playback.ended;
  const { surface, controlsVisible, revealControls } = usePlayerChrome({
    menuOpen:
      subtitleMenuOpen || audioMenuOpen || optionsOpen || episodeMenuOpen,
    keepVisible: skipFocused || creditsVisible,
    playing: playback.playing,
    buffering: playback.buffering,
    error: playback.error,
    ended: playback.ended,
  });
  useEffect(() => {
    if (!activeCredits) focusedCredits.current = undefined;
    if (
      !creditsVisible ||
      !activeCredits ||
      focusedCredits.current === activeCredits.start
    )
      return;
    // Run after dialog cleanup restores its previous focus.
    const timer = window.setTimeout(() => {
      focusById("player-next-episode");
      focusedCredits.current = activeCredits.start;
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeCredits, creditsVisible]);
  const { countdown, cancelledNext, setCancelledNext, reset } = useNextEpisode({
    ended: playback.ended,
    next,
    autoplay: preferences.autoplay,
    onNext,
  });
  const {
    capturedSubtitle,
    subtitles,
    chooseSubtitle,
    loadSubtitle,
    open: openSubtitles,
    close: closeSubtitles,
  } = useSubtitleSession({
    media,
    episode,
    source,
    preferences,
    report,
    video: playback.video,
    setSubtitleMenuOpen,
  });
  const closeOptions = () => {
    setOptionsOpen(false);
    requestAnimationFrame(() => {
      if (
        surface.current &&
        !surface.current.querySelector("[data-focus-scope]")
      )
        focusById("player-source");
    });
  };
  const retry = () => {
    if (expiredPosition !== undefined) {
      recoverExpired(expiredPosition);
      return;
    }
    playback.resetResume();
    playback.setError("");
    playback.setBuffering(true);
    if (captured) stream.retry();
    else playback.video.current?.load();
  };
  const replay = () => {
    playback.setEnded(false);
    reset();
    if (playback.video.current) {
      playback.seekTo(0);
      playback.toggle();
    }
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
        onPlaying={() => {
          revealControls();
          playback.videoProps.onPlaying();
        }}
        onPause={() => {
          revealControls();
          playback.videoProps.onPause();
        }}
      >
        {source.subtitleUrl && !capturedSubtitle.vttUrl && (
          <track
            kind="subtitles"
            src={source.subtitleUrl}
            srcLang="en"
            label="External subtitles"
            default={subtitles}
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
      {introKey &&
        !dismissedIntros.has(introKey) &&
        !creditsVisible &&
        !subtitleMenuOpen &&
        !audioMenuOpen &&
        !optionsOpen &&
        !episodeMenuOpen &&
        !playback.buffering &&
        !playback.error &&
        !playback.ended && (
          <SkipIntroButton
            key={introKey}
            autoFocus={!!activeIntro}
            onFocusChange={setSkipFocused}
            restoreFocus={() =>
              focusById(controlsVisible ? "player-toggle" : "player-surface")
            }
            onDismiss={() => {
              revealControls();
              focusById("player-toggle");
              setDismissedIntros((dismissed) =>
                new Set(dismissed).add(introKey),
              );
            }}
            onSkip={() => {
              const video = playback.video.current;
              if (!video || !Number.isFinite(video.duration)) return;
              // Recheck the actual clock in case it advanced beyond the displayed segment.
              const segment = introToSkip(introSegments, video.currentTime);
              if (!segment || segment.end >= video.duration) return;
              revealControls();
              focusById("player-toggle");
              playback.seekTo(segment.end);
            }}
          />
        )}
      <PlayerControls
        media={media}
        episode={episode}
        next={next}
        onNext={onNext}
        playing={playback.playing}
        time={playback.timelineTime}
        duration={playback.duration}
        buffered={playback.buffered}
        buffering={playback.buffering}
        error={playback.error}
        subtitles={subtitles}
        subtitleSelection={capturedSubtitle.selected}
        subtitleMenuOpen={subtitleMenuOpen}
        back={back}
        onOpenOptions={() => setOptionsOpen(true)}
        optionsOpen={optionsOpen}
        episodeMenuOpen={episodeMenuOpen}
        onOpenEpisodes={() => setEpisodeMenuOpen(true)}
        getSeekTime={playback.getSeekTime}
        onSeekActivity={revealControls}
        seekTo={playback.seekTo}
        seek={(delta) => {
          revealControls();
          playback.seek(delta);
        }}
        toggle={playback.toggle}
        onOpenSubtitles={() => {
          openSubtitles();
        }}
        audioLabel={
          stream.audioTracks.length > 1
            ? (stream.audioTracks.find(
                (track) => track.id === stream.selectedAudioId,
              )?.label ?? "Choose track")
            : undefined
        }
        audioMenuOpen={audioMenuOpen}
        onOpenAudio={() => setAudioMenuOpen(true)}
      />
      {optionsOpen && !playback.error && !playback.ended && (
        <PlaybackOptions
          current={captured ? (source.captureProvider ?? "vidsrc") : "native"}
          quality={stream.quality}
          activeHeight={activeHeight}
          onProvider={(provider) => {
            closeOptions();
            switchProvider(provider, playback.getRecoveryPosition());
          }}
          onQuality={stream.selectQuality}
          onEdit={
            !captured
              ? () => {
                  closeOptions();
                  edit();
                }
              : undefined
          }
          onClose={closeOptions}
        />
      )}
      {audioMenuOpen &&
        stream.audioTracks.length > 1 &&
        !playback.error &&
        !playback.ended && (
          <AudioMenu
            tracks={stream.audioTracks}
            selectedId={stream.selectedAudioId}
            onClose={() => setAudioMenuOpen(false)}
            onChoose={(id) => {
              if (stream.selectAudio(id)) setAudioMenuOpen(false);
            }}
          />
        )}
      {episodeMenuOpen && episode && !playback.error && !playback.ended && (
        <EpisodeMenu
          media={media}
          episode={episode}
          client={client}
          onChoose={onEpisode}
          onClose={() => {
            revealControls();
            setEpisodeMenuOpen(false);
          }}
        />
      )}
      <PlayerModals
        streamProvider={source.captureProvider}
        error={playback.error}
        ended={playback.ended}
        next={next}
        cancelledNext={cancelledNext}
        autoplay={preferences.autoplay}
        countdown={countdown}
        media={media}
        episode={episode}
        language={preferences.language}
        subtitleLabels={[
          ...(source.subtitleLabels ?? []),
          ...(source.subtitleUrl ? ["Attached subtitles"] : []),
        ]}
        onLoadSubtitle={loadSubtitle}
        subtitleSelection={capturedSubtitle.selected}
        subtitleTiming={capturedSubtitle.timing}
        failedSources={failedSources}
        subtitleMenuOpen={subtitleMenuOpen}
        onChooseSubtitle={chooseSubtitle}
        onCloseSubtitles={closeSubtitles}
        back={back}
        edit={captured ? undefined : edit}
        chooseSource={
          isDirectHost()
            ? (provider) =>
                switchProvider(
                  provider,
                  expiredPosition ?? playback.getRecoveryPosition(),
                  true,
                )
            : undefined
        }
        retry={retry}
        onNext={onNext}
        onStay={() => setCancelledNext(true)}
        onReplay={replay}
      />
    </main>
  );
}
