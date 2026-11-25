import { useCallback, useEffect, useRef, useState } from "react";
import type { Source } from "../../types";
import { postNativeMessage } from "../../platform/nativeBridge";

const claimTimeout = 10000;

export function useCapturedSubtitles(
  source: Source,
  report: (message: string) => void,
): {
  selected: string | null;
  vttUrl: string | null;
  claim: (label: string | null) => void;
  load: (label: string, text: string) => void;
} {
  const [selected, setSelected] = useState<string | null>(null);
  const [vttUrl, setVttUrl] = useState<string | null>(null);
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
    replaceUrl(URL.createObjectURL(new Blob([text], { type: "text/vtt" })));
    setSelected(label);
  };
  return { selected, vttUrl, claim, load };
}
