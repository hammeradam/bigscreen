import { useLayoutEffect, useRef, useState } from "react";
import type { Progress } from "../types";
import { storage } from "../lib/storage";
import { focusById } from "../lib/remote";
import { Button, Card } from "./UI";

export function ContinueWatching({
  items,
  resume,
  removed,
  restored,
}: {
  items: Progress[];
  resume: (entry: Progress) => void;
  removed: (key: string) => void;
  restored: (entry: Progress) => void;
}) {
  const [managing, setManaging] = useState(false);
  const [undo, setUndo] = useState<Progress>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pendingFocus = useRef<string>();
  useLayoutEffect(() => {
    if (pendingFocus.current) {
      focusById(pendingFocus.current);
      pendingFocus.current = undefined;
    }
  });
  async function remove(entry: Progress) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await storage.removeProgress(entry.key);
      const index = items.findIndex((item) => item.key === entry.key);
      const next = items[index + 1] || items[index - 1];
      pendingFocus.current = next ? `remove-${next.key}` : "continue-manage";
      setUndo(entry);
      removed(entry.key);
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
      const updated = { ...entry, watched: true, updatedAt: Date.now() };
      await storage.setProgress(updated);
      const next = items.find((item) => item.key !== entry.key);
      pendingFocus.current = next ? `remove-${next.key}` : "continue-manage";
      setUndo(entry);
      restored(updated);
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
      await storage.setProgress(undo);
      pendingFocus.current = `remove-${undo.key}`;
      restored(undo);
      setUndo(undefined);
    } catch {
      setError("Could not undo removal. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  if (!items.length && !managing) return null;
  return (
    <section className="shelf continue-shelf" aria-label="Continue Watching">
      <div className="section-heading">
        <h2>Pick up where you left off</h2>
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
            setUndo(undefined);
            setError("");
            if (!items.length) pendingFocus.current = "hero-details";
          }}
        >
          {managing ? "Done" : "Manage"}
        </Button>
        {managing && undo && (
          <>
            <span role="status">Updated {undo.media.title}</span>
            <Button
              id="continue-undo"
              aria-label="Undo removal"
              aria-disabled={busy}
              onClick={() => void restore()}
            >
              Undo
            </Button>
          </>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {!items.length && (
        <p className="continue-empty">Your Continue Watching shelf is clear.</p>
      )}
      <div className="shelf-track" data-scroll-id="shelf-continue-watching">
        {items.map((entry) => (
          <div className="continue-item" key={entry.key}>
            <Card
              media={entry.media}
              id={`continue-${entry.key}`}
              wide
              progress={entry}
              open={() => resume(entry)}
            />
            {managing && (
              <>
                <Button
                  id={`remove-${entry.key}`}
                  className="continue-remove"
                  aria-label={`Remove ${entry.media.title}${entry.episode ? ` season ${entry.episode.season} episode ${entry.episode.number}` : ""} from Continue Watching`}
                  aria-disabled={busy}
                  onClick={() => void remove(entry)}
                >
                  Remove
                </Button>
                <Button
                  id={`mark-${entry.key}`}
                  className="continue-remove"
                  aria-disabled={busy}
                  onClick={() => void mark(entry)}
                >
                  Mark as watched
                </Button>
              </>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
