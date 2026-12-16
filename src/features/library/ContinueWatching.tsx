import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import type { CatalogClient } from "../../lib/tmdb";
import { Check, X } from "lucide-react";
import type { Progress } from "../../types";
import { focusById } from "../../lib/remote";
import { Button, Card } from "../../components/UI";

function ResumeItem({
  client,
  entry,
  managing,
  resume,
  children,
}: {
  client: CatalogClient;
  entry: Progress;
  managing: boolean;
  resume: (entry: Progress) => void;
  children: ReactNode;
}) {
  const { media, episode } = entry;
  const localArt = media.backdrop || episode?.still;
  const item = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (localArt || !item.current || seen || !window.IntersectionObserver)
      return;
    const observer = new IntersectionObserver(([card]) => {
      if (card.isIntersecting) setSeen(true);
    });
    observer.observe(item.current);
    return () => observer.disconnect();
  }, [localArt, seen]);
  const { data } = useQuery({
    queryKey: [
      "resume-art",
      client.scope,
      client.language,
      media.type,
      media.id,
    ],
    queryFn: ({ signal }) => client.backdrop(media.type, media.id, signal),
    enabled: !localArt && seen && client.live,
    staleTime: 30 * 60 * 1000,
    retry: false,
  });
  return (
    <div className="continue-item" ref={item}>
      <Card
        media={{ ...media, backdrop: localArt || data || null }}
        id={`continue-${entry.key}`}
        wide
        progress={entry}
        disabled={managing}
        open={() => resume(entry)}
        client={client}
      />
      {children}
    </div>
  );
}

export function ContinueWatching({
  client,
  items,
  resume,
  removeProgress,
  watchProgress,
  undoRemove,
}: {
  client: CatalogClient;
  items: Progress[];
  resume: (entry: Progress) => void;
  removeProgress: (key: string) => Promise<void>;
  watchProgress: (entry: Progress) => Promise<void>;
  undoRemove: () => Promise<void>;
}) {
  const [managing, setManaging] = useState(false);
  const [undo, setUndo] = useState<Progress>();
  const [undoAction, setUndoAction] = useState<"removed" | "watched">(
    "removed",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pendingFocus = useRef<string>();
  const shelf = useRef<HTMLElement>(null);
  const revealShelf = useRef(false);
  useLayoutEffect(() => {
    if (pendingFocus.current) {
      focusById(pendingFocus.current, { preventScroll: revealShelf.current });
      pendingFocus.current = undefined;
    }
    if (revealShelf.current) {
      shelf.current?.scrollIntoView({ block: "start", behavior: "auto" });
      revealShelf.current = false;
    }
  });
  async function remove(entry: Progress) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await removeProgress(entry.key);
      const index = items.findIndex((item) => item.key === entry.key);
      const next = items[index + 1] || items[index - 1];
      pendingFocus.current = next ? `remove-${next.key}` : "continue-manage";
      setUndo(entry);
      setUndoAction("removed");
    } catch {
      setError("Could not remove this title. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  async function mark(entry: Progress) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await watchProgress(entry);
      const next = items.find((item) => item.key !== entry.key);
      pendingFocus.current = next ? `remove-${next.key}` : "continue-manage";
      setUndo(entry);
      setUndoAction("watched");
    } catch {
      setError("Could not save watched status. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  async function restore() {
    if (!undo || busy) return;
    setBusy(true);
    setError("");
    try {
      await undoRemove();
      pendingFocus.current = `remove-${undo.key}`;
      setUndo(undefined);
    } catch {
      setError("Could not undo removal. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  if (!items.length && !managing) return null;
  return (
    <section
      ref={shelf}
      className="shelf continue-shelf"
      aria-label="Continue Watching"
    >
      <div className="section-heading">
        <h2>Continue Watching</h2>
        <Button
          id="continue-manage"
          aria-label={
            managing
              ? "Done managing Continue Watching"
              : "Manage Continue Watching"
          }
          aria-pressed={managing}
          aria-disabled={busy}
          onClick={() => {
            if (busy) return;
            setManaging(!managing);
            revealShelf.current = !managing;
            setUndo(undefined);
            setError("");
            pendingFocus.current = items.length
              ? `${managing ? "continue" : "remove"}-${items[0].key}`
              : "hero-details";
          }}
        >
          {managing ? "Done" : "Manage"}
        </Button>
      </div>
      {managing && (
        <p className="continue-manage-help">
          Remove a title from this row or mark it as watched. Choose Done to
          resume watching.
        </p>
      )}
      {managing && undo && (
        <div className="continue-feedback">
          <span role="status">
            {undoAction === "watched"
              ? `Marked ${undo.media.title} as watched`
              : `Removed ${undo.media.title}`}
          </span>
          <Button
            id="continue-undo"
            aria-label={
              undoAction === "watched" ? "Undo marking watched" : "Undo removal"
            }
            aria-disabled={busy}
            onClick={() => void restore()}
          >
            Undo
          </Button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {!items.length && (
        <p className="continue-empty">Your Continue Watching shelf is clear.</p>
      )}
      <div className="shelf-track" data-scroll-id="shelf-continue-watching">
        {items.map((entry) => (
          <ResumeItem
            key={entry.key}
            client={client}
            entry={entry}
            managing={managing}
            resume={resume}
          >
            {managing && (
              <div
                className="continue-item-actions"
                role="group"
                aria-label={`Manage ${entry.media.title}`}
              >
                <Button
                  id={`remove-${entry.key}`}
                  className="continue-remove"
                  aria-label={`Remove ${entry.media.title}${entry.episode ? ` season ${entry.episode.season} episode ${entry.episode.number}` : ""} from Continue Watching`}
                  aria-disabled={busy}
                  onClick={() => void remove(entry)}
                >
                  <X size={20} aria-hidden="true" />
                  <span>Remove</span>
                </Button>
                <Button
                  id={`mark-${entry.key}`}
                  aria-label={`Mark ${entry.media.title}${entry.episode ? ` season ${entry.episode.season} episode ${entry.episode.number}` : ""} as watched`}
                  className="continue-remove"
                  aria-disabled={busy}
                  onClick={() => void mark(entry)}
                >
                  <Check size={20} aria-hidden="true" />
                  <span>Mark as watched</span>
                </Button>
              </div>
            )}
          </ResumeItem>
        ))}
      </div>
    </section>
  );
}
