import Hls from "hls.js";
import { MediaPlayer, type MediaPlayerClass } from "dashjs";

export interface QualityOption {
  id: string;
  height: number;
  bitrate: number;
}

export interface QualityState {
  options: QualityOption[];
  selected: string | null;
}

export interface QualityBinding {
  select: (id: string | null) => void;
  dispose: () => void;
}

export function bindHlsQuality(
  engine: Hls,
  update: (state: QualityState) => void,
): QualityBinding {
  const options = () =>
    engine.levels.map(({ height, bitrate }, index) => ({
      id: String(index),
      height,
      bitrate,
    }));
  const refresh = () =>
    update({
      options: options(),
      selected: engine.manualLevel < 0 ? null : String(engine.manualLevel),
    });
  const events = [Hls.Events.MANIFEST_PARSED, Hls.Events.LEVELS_UPDATED];
  events.forEach((event) => engine.on(event, refresh));
  return {
    select(id) {
      if (id !== null && !options().some((option) => option.id === id))
        throw new Error("Quality unavailable");
      // Switch subsequent segments and let the existing buffer keep playing.
      engine.loadLevel = id === null ? -1 : Number(id);
      refresh();
    },
    dispose() {
      events.forEach((event) => engine.off(event, refresh));
    },
  };
}

export function bindDashQuality(
  engine: MediaPlayerClass,
  update: (state: QualityState) => void,
): QualityBinding {
  let selected: string | null = null;
  const options = () =>
    engine
      .getRepresentationsByType("video")
      .map(({ id, height, bandwidth }) => ({
        id,
        height,
        bitrate: bandwidth,
      }));
  const setAutomatic = (enabled: boolean) =>
    engine.updateSettings({
      streaming: { abr: { autoSwitchBitrate: { video: enabled } } },
    });
  const refresh = () => {
    const available = options();
    if (selected !== null && !available.some(({ id }) => id === selected)) {
      selected = null;
      setAutomatic(true);
    }
    update({ options: available, selected });
  };
  const events = [
    MediaPlayer.events.STREAM_INITIALIZED,
    MediaPlayer.events.STREAM_UPDATED,
  ];
  events.forEach((event) => engine.on(event, refresh));
  return {
    select(id) {
      if (id !== null && !options().some((option) => option.id === id))
        throw new Error("Quality unavailable");
      setAutomatic(id === null);
      try {
        if (id !== null) engine.setRepresentationForTypeById("video", id);
      } catch (error) {
        setAutomatic(selected === null);
        throw error;
      }
      selected = id;
      refresh();
    },
    dispose() {
      events.forEach((event) => engine.off(event, refresh));
    },
  };
}
