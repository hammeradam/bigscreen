import { useCallback, useEffect, useRef, useState } from "react";
import type { Source } from "../../types";
import { postNativeMessage } from "../../platform/nativeBridge";

import { shiftSubtitleTiming } from "./subtitleTiming";

const claimTimeout = 10000;

export function useCapturedSubtitles(
  source: Source,
  report: (message: string) => void,
): {
  selected: string | null;
  vttUrl: string | null;
  claim: (label: string | null) => void;
  timing?: { offset: number; adjust: (delta: number | null) => void };
  load: (label: string, text: string) => void;
} {
  const [selected, setSelected] = useState<string | null>(null);
  const [vttUrl, setVttUrl] = useState<string | null>(null);
  const original = useRef<string>();
  const offset = useRef(0);
  const pending = useRef<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const objectUrl = useRef<string | null>(null);
  const reportRef = useRef(report);
  useEffect(() => {
    reportRef.current = report;
  });
  const replaceUrl = useCallback((next: string | null) => {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = next;
    setVttUrl(next);
  }, []);
  useEffect(() => {
    const receive = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      const label = pending.current;
      if (!label || detail?.label !== label) return;
      if (typeof detail.text !== "string" || !detail.text.startsWith("WEBVTT"))
        return;
      pending.current = null;
      window.clearTimeout(timer.current);
      original.current = undefined;
      offset.current = 0;
      replaceUrl(
        URL.createObjectURL(new Blob([detail.text], { type: "text/vtt" })),
      );
      setSelected(label);
    };
    window.addEventListener("cinesphere-subtitle", receive);
    return () => window.removeEventListener("cinesphere-subtitle", receive);
  }, [replaceUrl]);
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    },
    [],
  );
  const claim = useCallback(
    (label: string | null) => {
      window.clearTimeout(timer.current);
      if (label === null) {
        pending.current = null;
        original.current = undefined;
        offset.current = 0;
        setSelected(null);
        replaceUrl(null);
        return;
      }
      if (!source.streamId) {
        reportRef.current(
          `That subtitle could not be loaded. Choose it again or open ${source.captureProvider === "vidy" ? "Vidy" : source.captureProvider === "vidlink" ? "VidLink" : "VidSrc"}.`,
        );
        return;
      }
      pending.current = label;
      postNativeMessage({
        kind: "subtitle-claim",
        launchId: source.streamId,
        label,
      });
      timer.current = window.setTimeout(() => {
        if (pending.current !== label) return;
        pending.current = null;
        reportRef.current(
          `That subtitle could not be loaded. Choose it again or open ${source.captureProvider === "vidy" ? "Vidy" : source.captureProvider === "vidlink" ? "VidLink" : "VidSrc"}.`,
        );
      }, claimTimeout);
    },
    [replaceUrl, source.streamId, source.captureProvider],
  );
  const load = (label: string, text: string) => {
    if (!text.startsWith("WEBVTT"))
      throw new Error("That subtitle could not be loaded.");
    window.clearTimeout(timer.current);
    pending.current = null;
    original.current = label.startsWith("OpenSubtitles · ") ? text : undefined;
    offset.current = 0;
    replaceUrl(URL.createObjectURL(new Blob([text], { type: "text/vtt" })));
    setSelected(label);
  };
  const adjust = (delta: number | null) => {
    if (!original.current) return;
    const next =
      delta === null
        ? 0
        : Math.max(-10000, Math.min(10000, offset.current + delta));
    if (next === offset.current) return;
    offset.current = next;
    const text = shiftSubtitleTiming(original.current, next);
    replaceUrl(URL.createObjectURL(new Blob([text], { type: "text/vtt" })));
  };
  return {
    selected,
    vttUrl,
    claim,
    load,
    timing: original.current ? { offset: offset.current, adjust } : undefined,
  };
}
