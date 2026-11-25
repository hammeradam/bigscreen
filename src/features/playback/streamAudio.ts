import Hls from "hls.js";
import { MediaPlayer, type MediaPlayerClass } from "dashjs";
import { audioOptions, type AudioState } from "../../lib/audioTracks";
export interface AudioBinding {
  select: (id: string) => void;
  dispose: () => void;
}
export function bindHlsAudio(
  engine: Hls,
  update: (state: AudioState) => void,
): AudioBinding {
  const refresh = () =>
    update({
      tracks: audioOptions(
        engine.audioTracks.map((track, index) => ({
          id: `hls:${index}`,
          label: track.name,
          language: track.lang,
          channels: track.attrs.CHANNELS?.split("/")[0],
          roles: track.attrs.CHARACTERISTICS?.includes(
            "public.accessibility.describes-video",
          )
            ? ["description"]
            : [],
        })),
      ),
      selectedId: engine.audioTrack >= 0 ? `hls:${engine.audioTrack}` : null,
    });
  engine.on(Hls.Events.AUDIO_TRACKS_UPDATED, refresh);
  engine.on(Hls.Events.AUDIO_TRACK_SWITCHED, refresh);
  refresh();
  return {
    select(id) {
      const index = engine.audioTracks.findIndex(
        (_, index) => `hls:${index}` === id,
      );
      if (index < 0) throw new Error("Audio track unavailable");
      engine.audioTrack = index;
    },
    dispose() {
      engine.off(Hls.Events.AUDIO_TRACKS_UPDATED, refresh);
      engine.off(Hls.Events.AUDIO_TRACK_SWITCHED, refresh);
    },
  };
}
export function bindDashAudio(
  engine: MediaPlayerClass,
  update: (state: AudioState) => void,
): AudioBinding {
  const tracks = () => engine.getTracksFor("audio");
  const key = (index: number) => `dash:${index}`;
  const refresh = () => {
    const available = tracks();
    const current = engine.getCurrentTrackFor("audio");
    const selected = available.findIndex(
      (track) =>
        track === current ||
        (!!current && track.index === current.index && track.id === current.id),
    );
    update({
      tracks: audioOptions(
        available.map((track, index) => ({
          id: key(index),
          label: track.labels?.[0]?.text,
          language: track.lang ?? undefined,
          roles: track.roles
            ?.map((role) => role.value)
            .filter((value): value is string => typeof value === "string"),
          channels: track.audioChannelConfiguration?.[0]?.value,
        })),
      ),
      selectedId: selected >= 0 ? key(selected) : null,
    });
  };
  const events = [
    MediaPlayer.events.STREAM_INITIALIZED,
    MediaPlayer.events.STREAM_UPDATED,
    MediaPlayer.events.TRACK_CHANGE_RENDERED,
  ];
  events.forEach((event) => engine.on(event, refresh));
  return {
    select(id) {
      const target = tracks().find((_, index) => key(index) === id);
      if (!target) throw new Error("Audio track unavailable");
      engine.setCurrentTrack(target, true);
      refresh();
    },
    dispose() {
      events.forEach((event) => engine.off(event, refresh));
    },
  };
}
interface NativeTrack {
  id: string;
  label: string;
  language: string;
  kind: string;
  enabled: boolean;
}
interface NativeTracks extends EventTarget {
  length: number;
  [index: number]: NativeTrack;
}
export function bindNativeAudio(
  video: HTMLVideoElement,
  update: (state: AudioState) => void,
): AudioBinding {
  const list = (video as HTMLVideoElement & { audioTracks?: NativeTracks })
    .audioTracks;
  const tracks = () =>
    list ? Array.from({ length: list.length }, (_, index) => list[index]) : [];
  const refresh = () => {
    const available = tracks();
    const selected = available.findIndex((track) => track.enabled);
    update({
      tracks: audioOptions(
        available.map((track, index) => ({
          id: `native:${index}`,
          label: track.label,
          language: track.language,
          roles: [track.kind],
        })),
      ),
      selectedId: selected >= 0 ? `native:${selected}` : null,
    });
  };
  const events = ["addtrack", "removetrack", "change"];
  events.forEach((event) => list?.addEventListener(event, refresh));
  video.addEventListener("loadedmetadata", refresh);
  refresh();
  return {
    select(id) {
      const available = tracks();
      const index = available.findIndex((_, index) => `native:${index}` === id);
      if (index < 0) throw new Error("Audio track unavailable");
      available.forEach((track, i) => {
        track.enabled = i === index;
      });
      refresh();
    },
    dispose() {
      events.forEach((event) => list?.removeEventListener(event, refresh));
      video.removeEventListener("loadedmetadata", refresh);
    },
  };
}
