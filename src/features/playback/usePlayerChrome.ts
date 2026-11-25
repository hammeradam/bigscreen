import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { focusById } from "../../lib/remote";
import { isBackKey, isNavigationKey, isVolumeKey } from "../../lib/keys";
export function usePlayerChrome({
  menuOpen = false,
  keepVisible = false,
  playing,
  buffering,
  error,
  ended,
}: {
  menuOpen?: boolean;
  keepVisible?: boolean;
  playing: boolean;
  buffering: boolean;
  error: string;
  ended: boolean;
}) {
  const surface = useRef<HTMLElement>(null);
  const [chromeShown, setChromeShown] = useState(true);
  const [activity, setActivity] = useState(0);
  const controlsVisible =
    keepVisible ||
    menuOpen ||
    chromeShown ||
    !playing ||
    buffering ||
    !!error ||
    ended;
  const revealControls = () => {
    setChromeShown(true);
    setActivity((value) => value + 1);
  };
  useEffect(() => {
    if (keepVisible || menuOpen || !playing || buffering || error || ended)
      return;
    const timer = window.setTimeout(() => setChromeShown(false), 3000);
    return () => window.clearTimeout(timer);
  }, [keepVisible, menuOpen, playing, buffering, error, ended, activity]);
  useLayoutEffect(() => {
    if (!controlsVisible) surface.current?.focus({ preventScroll: true });
    else if (document.activeElement === surface.current && !error && !ended)
      focusById("player-toggle");
  }, [controlsVisible, error, ended]);
  useEffect(() => {
    const wake = (event: KeyboardEvent) => {
      if (isBackKey(event) || isVolumeKey(event)) return;
      if (!controlsVisible && isNavigationKey(event)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      revealControls();
    };
    document.addEventListener("keydown", wake, true);
    return () => document.removeEventListener("keydown", wake, true);
  }, [controlsVisible]);
  return { surface, controlsVisible, revealControls };
}
