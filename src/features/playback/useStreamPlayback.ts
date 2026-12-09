import { useEffect, useRef, useState, type RefObject } from "react";
import { useLatest } from "../../app/useLatest";
import {
  bindDashAudio,
  bindHlsAudio,
  bindNativeAudio,
  type AudioBinding,
} from "./streamAudio";
import {
  bindDashQuality,
  bindHlsQuality,
  type QualityBinding,
  type QualityState,
} from "./streamQuality";
import type { AudioState } from "../../lib/audioTracks";
import { MediaPlayer, type MediaPlayerClass } from "dashjs";
import Hls, {
  type FragmentLoaderContext,
  type LoaderCallbacks,
  type Loader,
  type HlsConfig,
  type LoaderConfiguration,
} from "hls.js";
import {
  createStreamSource,
  streamErrorMessage,
  stripStreamPrefix,
  prepareVidyHlsStream,
  vidyStreamErrorMessage,
} from "../../lib/streamHandoff";
import type { Source, StreamVariant } from "../../types";
const BaseLoader = Hls.DefaultConfig.loader as new (
  config: HlsConfig,
) => Loader<FragmentLoaderContext>;
class StreamLoader extends BaseLoader {
  load(
    context: FragmentLoaderContext,
    config: LoaderConfiguration,
    callbacks: LoaderCallbacks<FragmentLoaderContext>,
  ) {
    super.load(context, config, {
      ...callbacks,
      onSuccess(response, stats, ctx, network) {
        try {
          if (response.data instanceof ArrayBuffer)
            response.data = stripStreamPrefix(response.data);
        } catch {
          callbacks.onError(
            { code: 0, text: "Unsupported video segment" },
            ctx,
            network,
            stats,
          );
          return;
        }
        callbacks.onSuccess(response, stats, ctx, network);
      },
    });
  }
}
export function useStreamPlayback(
  video: RefObject<HTMLVideoElement>,
  playlist: string | undefined,
  fail: (error: string) => void,
  variants?: StreamVariant[],
  dash?: Source["dash"],
  hls?: Source["hls"],
  report: (message: string) => void = fail,
  onExpired?: () => void,
) {
  const [attempt, setAttempt] = useState(0);
  const [audio, setAudio] = useState<AudioState>({
    tracks: [],
    selectedId: null,
  });
  const [quality, setQuality] = useState<QualityState>({
    options: [],
    selected: null,
  });
  const qualityBinding = useRef<QualityBinding>();
  const audioBinding = useRef<AudioBinding>();
  const latestReport = useLatest(report);
  const expire = useLatest(onExpired);
  useEffect(() => {
    setAudio({ tracks: [], selectedId: null });
    setQuality({ options: [], selected: null });
    if (!video.current) return;
    const connect = (binding: AudioBinding, videoQuality?: QualityBinding) => {
      qualityBinding.current = videoQuality;
      audioBinding.current = binding;
      return () => {
        binding.dispose();
        videoQuality?.dispose();
        if (qualityBinding.current === videoQuality)
          qualityBinding.current = undefined;
        if (audioBinding.current === binding) audioBinding.current = undefined;
      };
    };
    if (dash) {
      const element = video.current;
      if (
        typeof MediaSource === "undefined" ||
        !dash.codecs.every((codec) =>
          MediaSource.isTypeSupported(`video/mp4; codecs="${codec}"`),
        )
      ) {
        fail(
          "This TV cannot decode this stream's video. Open VidLink to continue.",
        );
        return;
      }
      const prefix = dash.url.slice(0, dash.url.lastIndexOf("/") + 1);
      let disposed = false;
      let expiryTimer: ReturnType<typeof setTimeout> | undefined;
      let engine: MediaPlayerClass | undefined;
      let disconnectTracks: (() => void) | undefined;
      const stop = (onStop: () => void) => {
        if (disposed) return;
        disposed = true;
        clearTimeout(timeout);
        clearTimeout(expiryTimer);
        onStop();
        disconnectTracks?.();
        engine?.destroy();
        engine = undefined;
      };
      const failPlayback = () =>
        stop(() =>
          fail("This stream could not be played. Retry or open VidLink."),
        );
      const timeout = setTimeout(
        () =>
          stop(() => fail("The stream did not start. Retry or open VidLink.")),
        30000,
      );
      const started = () => {
        // A playing audio timeline must never count as successful video playback.
        if (element.videoWidth === 0) return;
        clearTimeout(timeout);
      };
      element.addEventListener("playing", started);
      try {
        engine = MediaPlayer().create();
        disconnectTracks = connect(
          bindDashAudio(engine, setAudio),
          bindDashQuality(engine, setQuality),
        );
        engine.addRequestInterceptor((request) => {
          // The relay retains the same trusted-app authorization as all TV APIs.
          if (request.url.startsWith(prefix))
            request.headers = { ...request.headers, "X-CineSphere-TV": "1" };
          return Promise.resolve(request);
        });
        engine.addResponseInterceptor((response) => {
          if (
            !disposed &&
            expiryTimer === undefined &&
            response.status === 410 &&
            response.url?.startsWith(prefix) &&
            expire.current
          ) {
            // Let dash.js finish its response callback before destroying it.
            expiryTimer = setTimeout(() => stop(() => expire.current?.()), 0);
          }
          return Promise.resolve(response);
        });
        engine.updateSettings({
          debug: { logLevel: 0 },
          streaming: {
            text: { defaultEnabled: false },
            lastMediaSettingsCachingInfo: { enabled: false },
          },
        });
        engine.on(MediaPlayer.events.ERROR, () => {
          if (expiryTimer === undefined) failPlayback();
        });
        engine.initialize(element, dash.url, true);
      } catch {
        failPlayback();
      }
      return () => {
        disposed = true;
        clearTimeout(timeout);
        clearTimeout(expiryTimer);
        element.removeEventListener("playing", started);
        disconnectTracks?.();
        engine?.destroy();
      };
    }
    if (hls) {
      const element = video.current;
      if (!Hls.isSupported()) {
        fail(
          "This TV cannot play this stream directly. Open Vidy to continue.",
        );
        return;
      }
      let address: string;
      try {
        address = prepareVidyHlsStream(hls).url;
      } catch {
        fail("Invalid Vidy HLS handoff.");
        return;
      }
      const prefix = address.slice(0, address.lastIndexOf("/") + 1);
      let disposed = false;
      const engine = new Hls({
        enableWorker: false,
        maxBufferLength: 20,
        maxMaxBufferLength: 30,
        backBufferLength: 30,
        xhrSetup(xhr, url) {
          if (!url.startsWith(prefix))
            throw new Error("Invalid Vidy resource.");
          xhr.setRequestHeader("X-CineSphere-TV", "1");
        },
      });
      const disconnectTracks = connect(
        bindHlsAudio(engine, setAudio),
        bindHlsQuality(engine, setQuality),
      );
      const stop = (onStop: () => void) => {
        if (disposed) return;
        disposed = true;
        onStop();
        disconnectTracks();
        engine.stopLoad();
        clearTimeout(timeout);
      };
      const timeout = setTimeout(
        () => stop(() => fail("The stream did not start. Retry or open Vidy.")),
        30000,
      );
      const started = () => {
        // Tizen's hardware video path can play picture and sound while both
        // frame-counter APIs stay at zero. This is a startup watchdog, not
        // proof of decoded frames; diagnostics retain the actual counters.
        if (element.videoWidth > 0 && element.videoHeight > 0)
          clearTimeout(timeout);
      };
      element.addEventListener("playing", started);
      engine.on(Hls.Events.ERROR, (_, data) => {
        if (data.response?.code === 410 && expire.current) {
          stop(expire.current);
        } else if (data.fatal) {
          stop(() =>
            fail(vidyStreamErrorMessage(data.type, data.response?.code)),
          );
        }
      });
      engine.loadSource(address);
      engine.attachMedia(element);
      return () => {
        disposed = true;
        clearTimeout(timeout);
        element.removeEventListener("playing", started);
        disconnectTracks();
        engine.destroy();
      };
    }
    if (!playlist) return connect(bindNativeAudio(video.current, setAudio));
    if (!Hls.isSupported()) {
      fail(
        "This TV cannot play this stream directly. Open VidSrc to continue.",
      );
      return;
    }
    const element = video.current;
    const source = createStreamSource(playlist, variants);
    const engine = new Hls({
      fLoader: StreamLoader,
      enableWorker: false,
      maxBufferLength: 20,
      maxMaxBufferLength: 30,
      backBufferLength: 30,
    });
    const disconnectTracks = connect(
      bindHlsAudio(engine, setAudio),
      bindHlsQuality(engine, setQuality),
    );
    const timeout = setTimeout(() => {
      engine.stopLoad();
      fail("The stream did not start. Retry or open VidSrc.");
    }, 30000);
    const started = () => clearTimeout(timeout);
    element.addEventListener("playing", started);
    engine.on(Hls.Events.ERROR, (_, data) => {
      if (data.fatal) {
        clearTimeout(timeout);
        engine.stopLoad();
        fail(streamErrorMessage(data.details, data.response?.code));
      }
    });
    engine.loadSource(source.url);
    engine.attachMedia(element);
    return () => {
      clearTimeout(timeout);
      element.removeEventListener("playing", started);
      disconnectTracks();
      engine.destroy();
      source.release();
    };
  }, [video, playlist, fail, attempt, variants, dash, hls, expire]);
  return {
    retry: () => setAttempt((value) => value + 1),
    quality,
    selectQuality: (id: string | null) => {
      try {
        if (!qualityBinding.current) return false;
        qualityBinding.current.select(id);
        return true;
      } catch {
        latestReport.current("That video quality could not be selected.");
        return false;
      }
    },
    audioTracks: audio.tracks,
    selectedAudioId: audio.selectedId,
    selectAudio: (id: string) => {
      try {
        if (!audioBinding.current) return false;
        audioBinding.current.select(id);
        return true;
      } catch {
        latestReport.current(
          "That audio track could not be selected. Try another track.",
        );
        return false;
      }
    },
  };
}
