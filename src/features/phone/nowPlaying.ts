import type { NowPlaying } from "../../platform/directProtocol";

// The DOM-scraped phone state is built outside React, so the app publishes the
// native player's display metadata into this module-level slot.
let current: NowPlaying | null = null;

export function publishNowPlaying(value: NowPlaying | null) {
  current = value;
}

export function currentNowPlaying(): NowPlaying | null {
  return current;
}
