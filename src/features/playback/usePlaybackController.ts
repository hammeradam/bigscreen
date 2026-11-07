import { useEffect, useState } from "react";
import { useSelector } from "@tanstack/react-store";
import { createAppStores } from "../../app/store";
import { useLatest } from "../../app/useLatest";
import { storage } from "../../lib/storage";
import { isWatched } from "../../lib/progress";
import { playbackKey, type Preferences, type Progress } from "../../types";
export function usePlaybackController(
  preferences: Preferences,
  progress: Progress[],
  report: (message: string) => void,
  navigationGeneration: () => number = () => 0,
) {
  const latest = useLatest({
    preferences,
    progress,
    report,
    navigationGeneration,
  });
  const [{ playback: controller }] = useState(() =>
    createAppStores({
      source: (key) => storage.source(key),
      preferences: () => latest.current.preferences,
      position: (target) =>
        latest.current.progress.find(
          (p) =>
            p.key === playbackKey(target.media, target.episode) &&
            (!p.provider || p.positionKnown),
        )?.seconds ?? 0,
      restart: (target) =>
        latest.current.progress.some(
          (p) =>
            p.key === playbackKey(target.media, target.episode) && isWatched(p),
        ),
      report: (message) => latest.current.report(message),
      navigationGeneration: () => latest.current.navigationGeneration(),
    }),
  );
  useEffect(() => () => controller.cancelPending(), [controller]);
  const session = useSelector(controller.store, (state) => state);
  return { controller, session };
}
