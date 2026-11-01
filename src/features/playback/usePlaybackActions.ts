import type { Episode, Media, Preferences } from "../../types";
import type { createPlaybackController } from "./store";
import { toPlayableTarget } from "./session";
import { messageOf } from "../../lib/errors";
type Controller = ReturnType<typeof createPlaybackController>;
export function usePlaybackActions(
  controller: Controller,
  preferences: Preferences,
  report: (message: string) => void,
) {
  const open = async (
    action: () => Promise<unknown>,
    fallback = "The player could not be opened.",
  ) => {
    try {
      await action();
    } catch (error) {
      report(messageOf(error, fallback));
    }
  };
  const configureNative = (media: Media, episode?: Episode) =>
    open(() => controller.openSource(toPlayableTarget(media, episode)));
  const resumeNative = (media: Media, episode?: Episode) =>
    open(() =>
      controller.requestPlay(toPlayableTarget(media, episode), "native", true),
    );
  const play = (
    media: Media,
    episode?: Episode,
    provider = preferences.playbackProvider,
  ) =>
    open(() =>
      controller.requestPlay(toPlayableTarget(media, episode), provider),
    );
  return { configureNative, resumeNative, play };
}
