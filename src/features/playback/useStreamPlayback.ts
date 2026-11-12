import { useEffect, useState, type RefObject } from "react";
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
  hasStreamPicture,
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
) {
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!video.current) return;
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
      let disposed = false;
      let engine: MediaPlayerClass | undefined;
      const stop = (message: string) => {
        if (disposed) return;
        disposed = true;
        clearTimeout(timeout);
        engine?.destroy();
        engine = undefined;
        fail(message);
      };
      const timeout = setTimeout(
        () => stop("The stream did not start. Retry or open VidLink."),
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
        engine.addRequestInterceptor((request) => {
          // The relay retains the same trusted-app authorization as all TV APIs.
          if (
            request.url.startsWith(
              dash.url.slice(0, dash.url.lastIndexOf("/") + 1),
            )
          )
            request.headers = { ...request.headers, "X-CineSphere-TV": "1" };
          return Promise.resolve(request);
        });
        engine.updateSettings({
          debug: { logLevel: 0 },
          streaming: { text: { defaultEnabled: false } },
        });
        engine.on(MediaPlayer.events.ERROR, () =>
          stop("This stream could not be played. Retry or open VidLink."),
        );
        engine.initialize(element, dash.url, true);
      } catch {
        stop("This stream could not be played. Retry or open VidLink.");
      }
      return () => {
        disposed = true;
        clearTimeout(timeout);
        element.removeEventListener("playing", started);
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
      const stop = (message: string) => {
        if (disposed) return;
        engine.stopLoad();
        clearTimeout(timeout);
        clearInterval(picture);
        fail(message);
      };
      const timeout = setTimeout(
        () => stop("The stream did not start. Retry or open Vidy."),
        30000,
      );
      const picture = setInterval(() => {
        if (hasStreamPicture(element)) {
          clearTimeout(timeout);
          clearInterval(picture);
        }
      }, 250);
      engine.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal)
          stop("This stream could not be played. Retry or open Vidy.");
      });
      engine.loadSource(address);
      engine.attachMedia(element);
      return () => {
        disposed = true;
        clearTimeout(timeout);
        clearInterval(picture);
        engine.destroy();
      };
    }
    if (!playlist) return;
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
      engine.destroy();
      source.release();
    };
  }, [video, playlist, fail, attempt, variants, dash, hls]);
  return () => setAttempt((value) => value + 1);
}
