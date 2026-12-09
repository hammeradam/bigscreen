import { SourcePicker } from "./SourcePicker";
import type { CaptureProvider } from "../../lib/providers";
import { SubtitleMenu } from "./SubtitleMenu";
import type { ComponentProps } from "react";
import { Check } from "lucide-react";
import type { Episode, Media } from "../../types";
import type { SubtitleDownload } from "../../lib/openSubtitles";
import { Artwork, Button, Modal, PlayIcon } from "../../components/UI";
export function PlayerModals({
  streamProvider,
  error,
  ended,
  next,
  cancelledNext,
  autoplay,
  countdown,
  media,
  episode,
  subtitleLabels,
  language,
  onLoadSubtitle,
  subtitleSelection,
  subtitleTiming,
  failedSources,
  subtitleMenuOpen,
  onChooseSubtitle,
  onCloseSubtitles,
  back,
  edit,
  chooseSource,
  retry,
  onNext,
  onStay,
  onReplay,
}: {
  streamProvider?: CaptureProvider;
  error: string;
  ended: boolean;
  next?: Episode;
  cancelledNext: boolean;
  autoplay: boolean;
  countdown: number;
  media: Media;
  episode?: Episode;
  subtitleLabels?: string[];
  language: string;
  onLoadSubtitle: (
    download: SubtitleDownload,
    signal: AbortSignal,
  ) => Promise<void>;
  subtitleTiming?: ComponentProps<typeof SubtitleMenu>["timing"];
  failedSources?: CaptureProvider[];
  subtitleSelection: string | null;
  subtitleMenuOpen: boolean;
  onChooseSubtitle: (label: string | null) => void;
  onCloseSubtitles: () => void;
  back: () => void;
  edit?: () => void;
  chooseSource?: (provider: CaptureProvider) => void;
  retry: () => void;
  onNext: () => void;
  onStay: () => void;
  onReplay: () => void;
}) {
  return (
    <>
      {subtitleMenuOpen && !error ? (
        <SubtitleMenu
          labels={subtitleLabels ?? []}
          media={media}
          episode={episode}
          language={language}
          onLoad={onLoadSubtitle}
          selected={subtitleSelection}
          timing={subtitleTiming}
          onChoose={onChooseSubtitle}
          onClose={onCloseSubtitles}
        />
      ) : null}
      {error && (
        <SourcePicker
          media={media}
          episode={episode}
          failedProvider={streamProvider}
          failedSources={failedSources}
          error={error}
          edit={edit}
          onChoose={chooseSource}
          retry={retry}
          back={back}
        />
      )}
      {ended && !error && (
        <Modal
          label="Playback finished"
          initial={next && !cancelledNext ? "player-next" : "player-replay"}
          onClose={back}
        >
          <div className="playback-dialog-heading">
            <Check aria-hidden="true" />
            <h2>
              {next && !cancelledNext ? "One more episode?" : "That’s a wrap."}
            </h2>
          </div>
          <p>
            {media.title}
            {episode ? ` · ${episode.title}` : ""}
          </p>
          {next && !cancelledNext && (
            <section className="up-next-preview" aria-label="Up next">
              <div className="up-next-art card-art" aria-hidden="true">
                <Artwork path={next.still} alt="" />
              </div>
              <div className="up-next-copy">
                <span className="up-next-label">Up next</span>
                <h3 id="up-next-title">{next.title}</h3>
                <p id="up-next-meta">
                  Season {next.season} · Episode {next.number}
                  {next.runtime ? ` · ${next.runtime} min` : ""}
                </p>
                {autoplay && (
                  <p className="up-next-countdown" role="status">
                    Starts in {countdown} seconds
                  </p>
                )}
              </div>
            </section>
          )}
          <div
            className={`actions playback-dialog-actions ${next && !cancelledNext ? "has-next" : ""}`}
          >
            {next && !cancelledNext && (
              <>
                <Button
                  id="player-next"
                  className="primary"
                  aria-describedby="up-next-meta up-next-title"
                  onClick={onNext}
                >
                  <PlayIcon />
                  <span>Play next</span>
                </Button>
                <Button id="player-stay" onClick={onStay}>
                  Stay here
                </Button>
              </>
            )}
            <Button
              id="player-replay"
              className={next && !cancelledNext ? "" : "primary"}
              onClick={onReplay}
            >
              Play again
            </Button>
            <Button id="player-end-back" onClick={back}>
              Back to details
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
