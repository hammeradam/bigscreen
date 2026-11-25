import type { Episode, Media, Preferences } from "../types";
import type { RemoteCommand } from "../platform/directProtocol";
import { messageOf } from "../lib/errors";
export type ExternalPlaybackPorts = {
  details: (target: Pick<Media, "id" | "type">) => Promise<Media>;
  episodes: (media: Media, season: number) => Promise<Episode[]>;
  navigationGeneration: () => number;
  playbackState: () => unknown;
  context: () => unknown;
  open: (media: Media, season?: number) => void;
  play: (
    media: Media,
    episode: Episode | undefined,
    command: RemoteCommand,
    provider?: Preferences["playbackProvider"],
  ) => Promise<void>;
  report: (message: string) => void;
};
export function createExternalPlaybackIntent(ports: ExternalPlaybackPorts) {
  let generation = 0;
  return {
    cancel() {
      generation++;
    },
    async resolve(
      command: RemoteCommand,
      options: {
        provider?: Preferences["playbackProvider"];
        onSuccess?: () => void;
        onError?: (message: string, media?: Media) => void;
      } = {},
    ) {
      if (
        (command.action !== "play" && command.action !== "open") ||
        !command.titleType ||
        !command.titleId
      )
        return;
      const operation = ++generation;
      const navigation = ports.navigationGeneration();
      const playback = ports.playbackState();
      const context = ports.context();
      let handedOff = false;
      const current = () =>
        operation === generation &&
        navigation === ports.navigationGeneration() &&
        context === ports.context() &&
        (handedOff || playback === ports.playbackState());
      let media: Media | undefined;
      try {
        media = await ports.details({
          type: command.titleType,
          id: command.titleId,
        });
        if (!current()) return;
        if (command.action === "open") {
          ports.open(media, command.season ?? undefined);
          return;
        }
        let episode: Episode | undefined;
        if (command.titleType === "tv") {
          if (!command.season || !command.episode)
            throw Error("Choose an episode before casting.");
          const episodes = await ports.episodes(media, command.season);
          if (!current()) return;
          episode = episodes.find((value) => value.number === command.episode);
          if (!episode) throw Error("That episode is not available.");
        }
        if (!current()) return;
        // The playback controller owns cancellation from this point onward.
        handedOff = true;
        await ports.play(media, episode, command, options.provider);
        if (current()) options.onSuccess?.();
      } catch (error) {
        if (!current()) return;
        const message = messageOf(error, "The TV could not open that title.");
        ports.report(message);
        options.onError?.(message, media);
      }
    },
  };
}
