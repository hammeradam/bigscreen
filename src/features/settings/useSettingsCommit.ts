import { useEffect, useRef, useState } from "react";
import { messageOf } from "../../lib/errors";
import { validateToken } from "../../lib/connection";
import type { Preferences } from "../../types";
export function useSettingsCommit(
  preferences: Preferences,
  save: (preferences: Preferences) => Promise<boolean>,
) {
  const [token, setToken] = useState(preferences.token);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const request = useRef<AbortController>();
  const returnFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (busy) return;
    const target = returnFocus.current;
    returnFocus.current = null;
    if (target?.isConnected && document.activeElement === document.body)
      target.focus({ preventScroll: true });
  }, [busy]);
  useEffect(() => () => request.current?.abort(), []);
  const commit = async (next: Preferences) => {
    if (busy) return;
    const controller = new AbortController();
    request.current = controller;
    returnFocus.current = document.activeElement as HTMLElement | null;
    setBusy(true);
    setNotice("");
    try {
      if (next.token && next.token !== preferences.token)
        await validateToken(next.token, controller.signal);
      if (controller.signal.aborted) return;
      if (await save(next)) setNotice("Saved on this device.");
    } catch (error) {
      if (controller.signal.aborted) return;
      setNotice(messageOf(error, "Connection failed. Please try again."));
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  };
  return { token, setToken, busy, notice, commit };
}
