import {
  useEffect,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Film, Play, BookmarkCheck, CircleAlert } from "lucide-react";
import type { Media, Progress } from "../types";
import { image, type CatalogClient } from "../lib/tmdb";
import { focusById } from "../lib/remote";
import { prefetchTitleLogo } from "./titleLogo";
import { prefetchCover } from "./coverArtwork";
export function Button({
  id,
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { id: string }) {
  return (
    <button {...props} data-focus={id} className={`button ${className}`}>
      {children}
    </button>
  );
}
export function Artwork({
  path,
  fallbackPath,
  alt,
  className = "",
  size = "w500",
  eager = false,
}: {
  path?: string | null;
  fallbackPath?: string | null;
  alt: string;
  className?: string;
  size?: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [path]);
  if ((!path || failed) && fallbackPath && fallbackPath !== path) {
    return (
      <Artwork
        path={fallbackPath}
        alt={alt}
        className={className}
        size={size}
        eager={eager}
      />
    );
  }
  return (
    <div className={`artwork ${className}`}>
      {path && !failed ? (
        <img
          src={image(path, size)}
          alt={alt}
          loading={eager ? "eager" : "lazy"}
          onError={() => setFailed(true)}
          draggable={false}
        />
      ) : (
        <div className="artwork-fallback">
          <Film size={44} />
          <span>{alt}</span>
        </div>
      )}
    </div>
  );
}
export function Card({
  media,
  id,
  open,
  saved,
  watched = false,
  progress,
  wide = false,
  disabled = false,
  client,
  focusLeft,
  focusUp,
}: {
  media: Media;
  id: string;
  open: () => void;
  saved?: boolean;
  watched?: boolean;
  progress?: Progress;
  wide?: boolean;
  disabled?: boolean;
  client?: CatalogClient;
  focusLeft?: string;
  focusUp?: string;
}) {
  const queryClient = useQueryClient();
  const prefetchArtwork = () => {
    prefetchCover(media);
    if (client) void prefetchTitleLogo(queryClient, client, media);
  };
  const episodeTitle = progress?.episode?.title?.trim();
  const episodeTitleId = `${id}-episode-title`;
  const episodeLabel = progress?.episode
    ? `S${progress.episode.season} · E${progress.episode.number} · `
    : "";
  const metadata = progress
    ? `${episodeLabel}${progress.provider ? "Open player" : progress.duration > 0 ? `${Math.max(0, Math.ceil((progress.duration - progress.seconds) / 60))} min left` : "Resume playback"}`
    : [media.year, media.type === "tv" ? "Series" : "Movie"]
        .filter(Boolean)
        .join(" · ");
  const metadataId = `${id}-metadata`;
  const savedId = `${id}-saved`;
  const watchedId = `${id}-watched`;
  return (
    <button
      className={`media-card ${wide ? "wide" : ""} ${episodeTitle ? "has-episode" : ""}`}
      disabled={disabled}
      data-focus={id}
      data-focus-left={focusLeft}
      data-focus-up={focusUp}
      onClick={open}
      onFocus={prefetchArtwork}
      onPointerEnter={prefetchArtwork}
      aria-describedby={`${episodeTitle ? `${episodeTitleId} ` : ""}${metadataId}${saved ? ` ${savedId}` : ""}${watched ? ` ${watchedId}` : ""}`}
      aria-label={
        progress
          ? `Resume ${media.title}${progress.episode ? `, season ${progress.episode.season}, episode ${progress.episode.number}` : ""}`
          : `Details for ${media.title}`
      }
    >
      <div className="card-art">
        <Artwork
          path={wide ? media.backdrop : media.poster}
          fallbackPath={wide ? media.poster : undefined}
          alt={media.title}
        />
        {progress && (
          <span className="resume-play" aria-hidden="true">
            <Play size={24} fill="currentColor" />
          </span>
        )}
        {saved && (
          <span className="saved-badge" id={savedId}>
            <BookmarkCheck size={22} aria-hidden="true" />
            <span className="sr-only">In My List</span>
          </span>
        )}
        {progress &&
          (!progress.provider || progress.positionKnown) &&
          progress.duration > 0 && (
            <div className="card-progress" aria-hidden="true">
              <i
                style={{
                  width: `${progress.duration > 0 ? Math.max(0, Math.min(100, (progress.seconds / progress.duration) * 100)) : 0}%`,
                }}
              />
            </div>
          )}
      </div>
      <span className="card-caption">
        <span className="card-title">{media.title}</span>
        {episodeTitle && (
          <span className="card-episode-title" id={episodeTitleId}>
            {episodeTitle}
          </span>
        )}
        <span className="card-meta" id={metadataId}>
          {metadata}
        </span>
        {watched && (
          <span className="card-meta card-watched" id={watchedId}>
            Watched
          </span>
        )}
      </span>
    </button>
  );
}
export function Shelf({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <section className="shelf">
      <div className="section-heading">
        <h2>{title}</h2>
        {subtitle && <span>{subtitle}</span>}
      </div>
      <div className="shelf-track" data-scroll-id={`shelf-${title}`}>
        {children}
      </div>
    </section>
  );
}
export function Empty({
  title,
  children,
  action,
  icon,
  tone = "neutral",
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  tone?: "neutral" | "error";
}) {
  return (
    <div className={`empty ${tone === "error" ? "empty-error" : ""}`}>
      <div className="empty-icon" aria-hidden="true">
        {icon ||
          (tone === "error" ? <CircleAlert size={48} /> : <Film size={48} />)}
      </div>
      <h2>{title}</h2>
      <p>{children}</p>
      {action}
    </div>
  );
}
export function Loading({
  label = "Finding your next great watch…",
}: {
  label?: string;
}) {
  return (
    <div className="loading" role="status">
      <span className="spinner" aria-hidden="true" /> {label}
    </div>
  );
}
export function Modal({
  children,
  label,
  initial,
  onClose,
}: {
  children: ReactNode;
  label: string;
  initial: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const previousElement = document.activeElement as HTMLElement;
    const previous = previousElement?.dataset.focus;
    return () => {
      setTimeout(() => {
        if (previous && previousElement.isConnected) focusById(previous);
      }, 0);
    };
  }, []);
  useEffect(() => {
    focusById(initial);
  }, [initial]);
  return (
    <div className="modal-scrim" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="modal"
        data-focus-scope
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </section>
    </div>
  );
}
export const PlayIcon = () => <Play size={24} fill="currentColor" />;
