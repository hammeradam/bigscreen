import { useEffect } from "react";
import { Check, X } from "lucide-react";
import { Button } from "../../components/UI";
import { isBackKey } from "../../lib/keys";
import {
  providerNames,
  webProviders,
  type WebProvider,
} from "../../lib/providers";
import { focusById } from "../../lib/remote";
import type { QualityState } from "./streamQuality";

export function PlaybackOptions({
  current,
  quality,
  activeHeight,
  onProvider,
  onQuality,
  onEdit,
  onClose,
}: {
  current: WebProvider | "native";
  quality: QualityState;
  activeHeight: number;
  onProvider: (provider: WebProvider) => void;
  onQuality: (id: string | null) => void;
  onEdit?: () => void;
  onClose: () => void;
}) {
  const providers = webProviders.filter((provider) => provider !== current);
  useEffect(() => {
    focusById("playback-options-close");
  }, []);
  useEffect(() => {
    const back = (event: KeyboardEvent) => {
      if (!isBackKey(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", back, true);
    return () => window.removeEventListener("keydown", back, true);
  }, [onClose]);
  const qualities = [...quality.options].sort(
    (a, b) => b.height - a.height || b.bitrate - a.bitrate,
  );
  const selectedHeight = qualities.find(
    ({ id }) => id === quality.selected,
  )?.height;
  const qualityMode =
    quality.selected === null
      ? "Auto"
      : selectedHeight
        ? `${selectedHeight}p selected`
        : "Manual";
  return (
    <>
      <div
        className="player-popup-dismiss"
        aria-hidden="true"
        onClick={onClose}
      />
      <section
        id="player-playback-options"
        className="player-popup playback-options"
        aria-label="Playback options"
        data-focus-scope
      >
        <div className="player-popup-heading">
          <h2>Playback options</h2>
          <Button
            id="playback-options-close"
            className="icon-button"
            aria-label="Close playback options"
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
        <div
          className="playback-options-group"
          role="group"
          aria-labelledby="playback-providers-heading"
        >
          <h3 id="playback-providers-heading">Provider</h3>
          <p>Current provider · {providerNames[current]}</p>
          <div className="subtitle-options subtitle-track-list">
            {providers.map((provider) => (
              <Button
                key={provider}
                id={`playback-provider-${provider}`}
                onClick={() => onProvider(provider)}
              >
                {providerNames[provider]}
              </Button>
            ))}
            {onEdit && (
              <Button id="playback-edit-source" onClick={onEdit}>
                Edit media source
              </Button>
            )}
          </div>
        </div>
        <div
          className="playback-options-group"
          role="group"
          aria-labelledby="playback-quality-heading"
        >
          <h3 id="playback-quality-heading">Quality</h3>
          {activeHeight > 0 && (
            <p role="status">
              {qualities.length > 1
                ? `${qualityMode} · playing at `
                : "Playing at "}
              {activeHeight}p
            </p>
          )}
          {qualities.length > 1 ? (
            <div className="subtitle-options subtitle-track-list">
              <Button
                id="playback-quality-auto"
                aria-pressed={quality.selected === null}
                onClick={() => onQuality(null)}
              >
                Auto
                {quality.selected === null && <Check aria-hidden="true" />}
              </Button>
              {qualities.map(({ id, height, bitrate }, index) => {
                const resolution = height > 0 ? `${height}p` : "";
                const label =
                  resolution &&
                  qualities.filter((option) => option.height === height)
                    .length === 1
                    ? resolution
                    : [resolution, `${(bitrate / 1e6).toFixed(2)} Mbps`]
                        .filter(Boolean)
                        .join(" · ");
                return (
                  <Button
                    key={id}
                    id={`playback-quality-${index}`}
                    aria-pressed={quality.selected === id}
                    onClick={() => onQuality(id)}
                  >
                    {label}
                    {quality.selected === id && <Check aria-hidden="true" />}
                  </Button>
                );
              })}
            </div>
          ) : (
            <p>
              {qualities[0]?.height > 0
                ? `${qualities[0].height}p · Fixed`
                : "No selectable qualities"}
            </p>
          )}
        </div>
      </section>
    </>
  );
}
