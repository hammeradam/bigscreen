import { stageSubtitle, stageSubtitleText } from "./stageSubtitle";
import { AudioMenu } from "./AudioMenu";
import { introAt, introToSkip } from "../../lib/introSegments";
import { focusById } from "../../lib/remote";
import { useEpisodeSegments } from "./useIntroSegments";
import { SkipIntroButton } from "./SkipIntroButton";
import { observeStreamDiagnostics } from "../../lib/playbackDiagnostics";
import { postNativeMessage } from "../../platform/nativeBridge";
import { useStreamPlayback } from "./useStreamPlayback";
import { useEffect, useRef, useState } from "react";
import { useLatest } from "../../app/useLatest";
import type {
  Episode,
  Media,
  Preferences,
  Progress,
  Source,
} from "../../types";
import { mediaKey, playbackKey } from "../../types";
import { storage } from "../../lib/storage";
import type { SubtitleDownload } from "../../lib/openSubtitles";
import { restoreSavedSubtitle } from "./restoreSavedSubtitle";
import { useVideoPlayback } from "./useVideoPlayback";
import { usePlayerChrome } from "./usePlayerChrome";
import { useNextEpisode } from "./useNextEpisode";
import { useTitleSubtitles } from "./useTitleSubtitles";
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
  const stream = useStreamPlayback(
    playback.video,
    source.playlist,
    playback.setError,
    source.streamVariants,
    source.dash,
    source.hls,
    report,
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
  const activeCredits = introAt(segments.credits, playback.time);
  const focusedCredits = useRef<number>();
  const [skipFocused, setSkipFocused] = useState(false);
  const [subtitleMenuOpen, setSubtitleMenuOpen] = useState(false);
  const subtitleRequest = useRef<AbortController | null>(null);
  useEffect(() => () => subtitleRequest.current?.abort(), []);
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  useEffect(() => {
    if (stream.audioTracks.length < 2 || playback.error || playback.ended)
      setAudioMenuOpen(false);
  }, [stream.audioTracks.length, playback.error, playback.ended]);
  const creditsVisible =
    !!episode &&
    !!next &&
    !!activeCredits &&
    !subtitleMenuOpen &&
    !audioMenuOpen &&
    !playback.buffering &&
    !playback.error &&
    !playback.ended;
  const { surface, controlsVisible, revealControls } = usePlayerChrome({
    menuOpen: subtitleMenuOpen || audioMenuOpen,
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
  const capturedSubtitle = useTitleSubtitles(
    media,
    episode,
    source,
    preferences.subtitles,
    report,
  );
  const savedKey = playbackKey(media, episode);
  const latestMedia = useLatest(media);
  const latestEpisode = useLatest(episode);
  const latestReport = useLatest(report);
  const latestLoad = useLatest(capturedSubtitle.load);
  const savedRestore = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    savedRestore.current = controller;
    void (async () => {
      try {
        const [saved, preference] = await Promise.all([
          storage.savedSubtitle(savedKey),
          storage.subtitlePreference(mediaKey(latestMedia.current)),
        ]);
        if (controller.signal.aborted || !saved) return;
        if (!(preference?.enabled ?? preferences.subtitles)) return;
        const restored = await restoreSavedSubtitle(
          saved,
          latestMedia.current,
          latestEpisode.current,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        if (restored.status === "missing") {
          await storage.clearSavedSubtitle(savedKey).catch(() => {});
          if (!controller.signal.aborted)
            latestReport.current(
              "Your saved OpenSubtitles subtitle is no longer available. Choose another in Subtitles.",
            );
          return;
        }
        const video = playback.video.current;
        if (!video) return;
        await stageSubtitleText(video, restored.text, controller.signal);
        if (
          controller.signal.aborted ||
          !video.isConnected ||
          playback.video.current !== video
        )
          return;
        latestLoad.current(restored.label, restored.text);
      } catch {
        if (!controller.signal.aborted)
          latestReport.current(
            "Your saved OpenSubtitles subtitle could not be restored.",
          );
      }
    })();
    return () => {
      controller.abort();
      if (savedRestore.current === controller) savedRestore.current = null;
    };
  }, [
    savedKey,
    preferences.subtitles,
    playback.video,
    latestMedia,
    latestEpisode,
    latestReport,
    latestLoad,
  ]);
  const subtitles = capturedSubtitle.enabled;
  useEffect(() => {
    const tracks = playback.video.current?.textTracks;
    if (tracks)
      for (let i = 0; i < tracks.length; i++)
        tracks[i].mode = subtitles ? "showing" : "hidden";
  }, [subtitles, playback.video]);
  const chooseSubtitle = async (label: string | null) => {
    savedRestore.current?.abort();
    subtitleRequest.current?.abort();
    const controller = new AbortController();
    subtitleRequest.current = controller;
    const video = playback.video.current;
    try {
      if (label === "Attached subtitles" && source.subtitleUrl && video) {
        await stageSubtitle(video, source.subtitleUrl, controller.signal);
        if (
          controller.signal.aborted ||
          !video.isConnected ||
          playback.video.current !== video
        )
          return;
      }
      capturedSubtitle.choose(label);
      setSubtitleMenuOpen(false);
    } catch (error) {
      if (!controller.signal.aborted) report((error as Error).message);
    }
  };
  const retry = () => {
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
      playback.video.current.currentTime = 0;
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
      {availableIntro &&
        !creditsVisible &&
        !subtitleMenuOpen &&
        !audioMenuOpen &&
        !playback.buffering &&
        !playback.error &&
        !playback.ended && (
          <SkipIntroButton
            key={`${availableIntro.start}-${availableIntro.end}`}
            autoFocus={!!activeIntro}
            onFocusChange={setSkipFocused}
            restoreFocus={() =>
              focusById(controlsVisible ? "player-toggle" : "player-surface")
            }
            onSkip={() => {
              const video = playback.video.current;
              if (!video || !Number.isFinite(video.duration)) return;
              // Recheck the actual clock in case it advanced beyond the displayed segment.
              const segment = introToSkip(introSegments, video.currentTime);
              if (!segment || segment.end >= video.duration) return;
              revealControls();
              focusById("player-toggle");
              video.currentTime = segment.end;
            }}
          />
        )}
      <PlayerControls
        media={media}
        episode={episode}
        next={next}
        onNext={onNext}
        source={source}
        playing={playback.playing}
        time={playback.time}
        duration={playback.duration}
        buffered={playback.buffered}
        buffering={playback.buffering}
        error={playback.error}
        subtitles={subtitles}
        subtitleSelection={capturedSubtitle.selected}
        subtitleMenuOpen={subtitleMenuOpen}
        back={back}
        edit={edit}
        getSeekTime={() => playback.video.current?.currentTime ?? playback.time}
        onSeekActivity={revealControls}
        seekTo={(target) => {
          const video = playback.video.current;
          if (video && Number.isFinite(video.duration))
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
        onOpenSubtitles={() => {
          savedRestore.current?.abort();
          setSubtitleMenuOpen(true);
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
        language={preferences.language}
        subtitleLabels={[
          ...(source.subtitleLabels ?? []),
          ...(source.subtitleUrl ? ["Attached subtitles"] : []),
        ]}
        onLoadSubtitle={async (download: SubtitleDownload, signal) => {
          const video = playback.video.current;
          if (!video) return;
          await stageSubtitleText(video, download.text, signal);
          if (
            signal.aborted ||
            !video.isConnected ||
            playback.video.current !== video
          )
            return;
          capturedSubtitle.load(download.label, download.text, {
            fileId: download.fileId,
            language: download.language,
          });
          setSubtitleMenuOpen(false);
        }}
        subtitleSelection={capturedSubtitle.selected}
        subtitleMenuOpen={subtitleMenuOpen}
        onChooseSubtitle={chooseSubtitle}
        onCloseSubtitles={() => {
          subtitleRequest.current?.abort();
          setSubtitleMenuOpen(false);
        }}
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
