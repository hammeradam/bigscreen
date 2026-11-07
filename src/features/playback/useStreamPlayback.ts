import { useEffect, useState, type RefObject } from "react";
import Hls, {
  type FragmentLoaderContext,
  type LoaderCallbacks,
  type Loader,
  type HlsConfig,
  type LoaderConfiguration,
} from "hls.js";
import { streamErrorMessage, stripStreamPrefix } from "../../lib/streamHandoff";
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
) {
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!playlist || !video.current) return;
    if (!Hls.isSupported()) {
      fail(
        "This TV cannot play this stream directly. Open VidSrc to continue.",
      );
      return;
    }
    const element = video.current;
    const blob = URL.createObjectURL(
      new Blob([playlist], { type: "application/vnd.apple.mpegurl" }),
    );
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
    engine.loadSource(blob);
    engine.attachMedia(element);
    return () => {
      clearTimeout(timeout);
      element.removeEventListener("playing", started);
      engine.destroy();
      URL.revokeObjectURL(blob);
    };
  }, [video, playlist, fail, attempt]);
  return () => setAttempt((value) => value + 1);
}
