import {
  useEffect,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { Film, Play, BookmarkCheck } from "lucide-react";
import type { Media, Progress } from "../types";
import { image } from "../lib/tmdb";
import { focusById } from "../lib/remote";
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
  alt,
  className = "",
  size = "w500",
  eager = false,
}: {
  path?: string | null;
  alt: string;
  className?: string;
  size?: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [path]);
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
  progress,
  wide = false,
}: {
  media: Media;
  id: string;
  open: () => void;
  saved?: boolean;
  progress?: Progress;
  wide?: boolean;
}) {
  return (
    <button
      className={`media-card ${wide ? "wide" : ""}`}
      data-focus={id}
      onClick={open}
      aria-label={
        progress
          ? `Resume ${media.title}${progress.episode ? `, season ${progress.episode.season}, episode ${progress.episode.number}` : ""}`
          : `Details for ${media.title}`
      }
    >
      <div className="card-art">
        <Artwork
          path={wide ? media.backdrop || media.poster : media.poster}
          alt={media.title}
        />
        {saved && (
          <span className="saved-badge">
            <BookmarkCheck size={22} />
          </span>
        )}
        {progress && (
          <div className="card-progress">
            <i
              style={{
                width: `${progress.duration > 0 ? Math.max(0, Math.min(100, (progress.seconds / progress.duration) * 100)) : 0}%`,
              }}
            />
          </div>
        )}
      </div>
      <span className="card-title">{media.title}</span>
      <span className="card-meta">
        {progress
          ? `${progress.episode ? `S${progress.episode.season} · E${progress.episode.number} · ` : ""}${Math.max(0, Math.ceil((progress.duration - progress.seconds) / 60))} min left`
          : `${media.year} · ${media.type === "tv" ? "Series" : "Movie"}`}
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
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <Film size={48} />
      <h2>{title}</h2>
      <p>{children}</p>
      {action}
    </div>
  );
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <span className="spinner" /> Finding your next great watch…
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
    const previous = (document.activeElement as HTMLElement)?.dataset.focus;
    return () => {
      setTimeout(() => focusById(previous), 0);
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
