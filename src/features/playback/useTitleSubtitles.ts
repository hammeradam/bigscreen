import { useCallback, useEffect, useRef, useState } from "react";
import { useLatest } from "../../app/useLatest";
import { storage } from "../../lib/storage";
import {
  matchSubtitleLabel,
  type SubtitlePreference,
} from "../../lib/subtitlePreferences";
import {
  mediaKey,
  playbackKey,
  type Episode,
  type Media,
  type Source,
} from "../../types";
import { useCapturedSubtitles } from "./useCapturedSubtitles";
export function useTitleSubtitles(
  media: Media,
  episode: Episode | undefined,
  source: Source,
  defaultEnabled: boolean,
  report: (message: string) => void,
) {
  const titleKey = mediaKey(media);
  const savedKey = playbackKey(media, episode);
  const captured = Boolean(source.playlist || source.dash || source.hls);
  const track = useCapturedSubtitles(source, report);
  const [externalEnabled, setExternalEnabled] = useState(false);
  const manualRevision = useRef(0);
  const pendingManual = useRef<string | null>(null);
  const latestReport = useLatest(report);
  const persist = useCallback(
    (value: SubtitlePreference) => {
      void storage
        .setSubtitlePreference(titleKey, value)
        .catch(() =>
          latestReport.current(
            "Subtitle preference could not be saved on this device.",
          ),
        );
    },
    [titleKey, latestReport],
  );
  const claim = track.claim;
  useEffect(() => {
    let active = true;
    if (manualRevision.current) return;
    void storage
      .subtitlePreference(titleKey)
      .then((saved) => {
        if (!active || manualRevision.current) return;
        if (!captured) {
          setExternalEnabled(saved?.enabled ?? defaultEnabled);
          return;
        }
        if (!saved?.enabled) return;
        if (source.subtitleUrl && saved.label === null)
          setExternalEnabled(true);
        const label = matchSubtitleLabel(
          saved.label,
          source.subtitleLabels ?? [],
        );
        if (label) claim(label);
      })
      .catch(() => {
        if (!active || manualRevision.current) return;
        if (!captured) setExternalEnabled(defaultEnabled);
        latestReport.current(
          "Subtitle preference could not be restored on this device.",
        );
      });
    return () => {
      active = false;
    };
  }, [
    titleKey,
    captured,
    defaultEnabled,
    source.subtitleLabels,
    source.subtitleUrl,
    claim,
    latestReport,
  ]);
  useEffect(() => {
    if (
      pendingManual.current &&
      track.selected === pendingManual.current &&
      track.vttUrl
    ) {
      pendingManual.current = null;
      setExternalEnabled(false);
      persist({ version: 1, enabled: true, label: track.selected });
    }
  }, [track.selected, track.vttUrl, persist]);
  const choose = (label: string | null) => {
    manualRevision.current++;
    void storage.clearSavedSubtitle(savedKey).catch(() => {});
    pendingManual.current = label;
    if (label === "Attached subtitles") {
      pendingManual.current = null;
      claim(null);
      setExternalEnabled(true);
      persist({ version: 1, enabled: true, label: null });
      return;
    }
    claim(label);
    if (label === null) {
      setExternalEnabled(false);
      persist({ version: 1, enabled: false, label: null });
    }
  };
  return {
    ...track,
    selected:
      track.selected ??
      (externalEnabled && source.subtitleUrl ? "Attached subtitles" : null),
    enabled: !!track.vttUrl || (externalEnabled && !!source.subtitleUrl),
    load: (
      label: string,
      text: string,
      saved?: { fileId: number; language: string },
    ) => {
      manualRevision.current++;
      pendingManual.current = null;
      track.load(label, text);
      setExternalEnabled(false);
      persist({ version: 1, enabled: true, label: label.slice(0, 128) });
      if (saved)
        void storage
          .setSavedSubtitle(savedKey, {
            version: 1,
            provider: "opensubtitles",
            fileId: saved.fileId,
            language: saved.language,
            label: label.slice(0, 256),
            savedAt: Date.now(),
          })
          .catch(() =>
            latestReport.current(
              "Subtitle preference could not be saved on this device.",
            ),
          );
    },
    choose,
  };
}
