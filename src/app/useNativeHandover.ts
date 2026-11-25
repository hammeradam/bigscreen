import { useEffect } from "react";
import { postNativeMessage } from "../platform/nativeBridge";
import {
  catalogTokenMessage,
  libraryMessage,
  progressMessage,
} from "../features/phone/handover";
import type { Media, Progress } from "../types";

/** Publish one coherent snapshot on changes and whenever the native host reconnects. */
export function useNativeHandover({
  saved,
  progress,
  follows,
  history,
  token,
  language,
}: {
  saved: Media[];
  progress: Progress[];
  follows: Parameters<typeof libraryMessage>[2];
  history: Parameters<typeof progressMessage>[1];
  token: string;
  language: string;
}) {
  useEffect(() => {
    const publish = () => {
      postNativeMessage(libraryMessage(saved, progress, follows));
      postNativeMessage(progressMessage(progress, history));
      postNativeMessage(catalogTokenMessage(token, language));
    };
    publish();
    window.addEventListener("cinesphere-native-ready", publish);
    return () => window.removeEventListener("cinesphere-native-ready", publish);
  }, [saved, progress, follows, history, token, language]);
}
