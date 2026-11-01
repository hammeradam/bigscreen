import {
  createPlaybackController,
  type PlaybackPorts,
} from "../features/playback/store";
/** App-scoped instances also keep tests independent of module singletons. */
export function createAppStores(playback: PlaybackPorts) {
  return { playback: createPlaybackController(playback) };
}
