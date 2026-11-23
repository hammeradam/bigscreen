import { useEffect, useState } from "react";
import {
  createExternalPlaybackIntent,
  type ExternalPlaybackPorts,
} from "./externalPlaybackIntent";
import { useLatest } from "./useLatest";
export function useExternalPlaybackIntent(ports: ExternalPlaybackPorts) {
  const latest = useLatest(ports);
  const [owner] = useState(() =>
    createExternalPlaybackIntent({
      details: (target) => latest.current.details(target),
      episodes: (media, season) => latest.current.episodes(media, season),
      navigationGeneration: () => latest.current.navigationGeneration(),
      playbackState: () => latest.current.playbackState(),
      context: () => latest.current.context(),
      open: (media, season) => latest.current.open(media, season),
      play: (media, episode, command, provider) =>
        latest.current.play(media, episode, command, provider),
      report: (message) => latest.current.report(message),
    }),
  );
  useEffect(() => () => owner.cancel(), [owner]);
  return owner;
}
