export const directProtocolVersion = 8;
export const commandTextLimit = 8192;
export const commandPositionLimit = 86400;
export const commandBackspaceLimit = 100;
export type RemoteField = { id: string; label: string; type: string };
export type DeviceVolume = { level: number; max: number; muted: boolean };
export type DeviceControls = {
  volume?: DeviceVolume | null;
  canPowerOff?: boolean;
} | null;
export type DirectPairing = { url: string; expiresAt: string | number };
export type DirectPending = { id: string; name: string; code: string };
export type DirectPhone = {
  id: string;
  name: string;
  connected: boolean;
  lastSeen: number | null;
  lastUsed: number;
};
export type NowPlaying = {
  title: string;
  poster: string | null;
  type: "movie" | "tv";
  season?: number | null;
  episode?: number | null;
  episodeTitle?: string | null;
  hasNext: boolean;
};
export type DirectStatus = {
  protocolVersion?: number;
  hostRevision?: number;
  pairing: DirectPairing | null;
  pending: DirectPending | null;
  paired: boolean;
  phoneName?: string;
  phones?: DirectPhone[];
  mode: string;
  title?: string;
  fields?: RemoteField[];
  playback?: {
    playing: boolean;
    time: number;
    duration: number;
    muted: boolean;
  } | null;
  nowPlaying?: NowPlaying | null;
  device?: DeviceControls;
  notice?: string;
};
export type RemoteCommand = {
  id: number;
  type: string;
  key?: string;
  fieldId?: string;
  text?: string;
  count?: number;
  direction?: "next" | "previous";
  delta?: number;
  position?: number | null;
  dx?: number;
  dy?: number;
  restart?: boolean;
  action?:
    | "play"
    | "open"
    | "up"
    | "down"
    | "mute"
    | "off"
    | "follow"
    | "unfollow"
    | "watched"
    | "unwatched";
  titleType?: "movie" | "tv";
  titleId?: number;
  season?: number;
  episode?: number;
};
export type AcceptedCommand = {
  id: number;
  accepted: true;
  hostRevision: number;
  acceptedAt: number;
};
export type DirectCommands = {
  commands: RemoteCommand[];
  paired: boolean;
  hostRevision?: number;
};
export type ProviderLaunchRequest = {
  launchId: string;
  url: string;
  hostRevision: number;
};
export function createLaunchId() {
  return `launch-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}
