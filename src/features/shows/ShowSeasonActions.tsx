import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MoreHorizontal } from "lucide-react";
import { isBackKey } from "../../lib/keys";
import { Button } from "../../components/UI";
import { focusById } from "../../lib/remote";
import { storage } from "../../lib/storage";
import type { Episode, Media } from "../../types";
import { validAirDate } from "./progress";
export function ShowSeasonActions({
  media,
  episodes,
  seasonName,
}: {
  media: Media;
  episodes: Episode[];
  seasonName: string;
}) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const position = () => {
      const anchor = container.current;
      const panel = anchor?.querySelector<HTMLElement>(".season-popover");
      if (!anchor || !panel) return;
      const bounds = anchor.getBoundingClientRect();
      const width = panel.getBoundingClientRect().width;
      const left = Math.max(
        12,
        Math.min(bounds.right - width, window.innerWidth - width - 12),
      );
      panel.style.left = `${left - bounds.left}px`;
      panel.style.right = "auto";
    };
    position();
    window.addEventListener("resize", position);
    return () => window.removeEventListener("resize", position);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    focusById("season-watch");
    const outside = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    const dismiss = (event: KeyboardEvent) => {
      if (!isBackKey(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setOpen(false);
      focusById("season-options");
    };
    document.addEventListener("keydown", dismiss, true);
    document.addEventListener("pointerdown", outside, true);
    return () => {
      document.removeEventListener("keydown", dismiss, true);
      document.removeEventListener("pointerdown", outside, true);
    };
  }, [open]);
  const [undo, setUndo] =
    useState<Awaited<ReturnType<typeof storage.setSeasonWatched>>>();
  const today = new Date();
  const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const eligible = episodes.filter(
    (e) => e.season > 0 && validAirDate(e.airDate) && e.airDate <= date,
  );
  const mutation = useMutation({
    mutationFn: async (action: "watch" | "unwatch" | "undo") => {
      if (action === "undo") {
        if (undo) await storage.restoreSeasonWatched(undo);
        setUndo(undefined);
      } else
        setUndo(
          await storage.setSeasonWatched(media, eligible, action === "watch"),
        );
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["library"] });
      await client.invalidateQueries({ queryKey: ["show-reminders"] });
    },
  });
  if (!eligible.length) return null;
  return (
    <div
      className="season-options"
      ref={container}
      data-focus-scope={open ? "" : undefined}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setOpen(false);
      }}
    >
      <Button
        id="season-options"
        className="show-icon-button"
        aria-label="Season actions"
        aria-controls={open ? "season-popover" : undefined}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <MoreHorizontal aria-hidden="true" />
      </Button>
      {open && (
        <section
          id="season-popover"
          className="season-popover"
          aria-label="Season actions"
        >
          <p className="season-popover-title">{seasonName}</p>
          <div
            className="season-actions"
            role="group"
            aria-label="Season history"
          >
            <Button
              id="season-watch"
              aria-disabled={mutation.isPending}
              onClick={() => {
                if (!mutation.isPending) mutation.mutate("watch");
              }}
            >
              Mark aired watched
            </Button>
            <Button
              id="season-unwatch"
              aria-disabled={mutation.isPending}
              onClick={() => {
                if (!mutation.isPending) mutation.mutate("unwatch");
              }}
            >
              Mark aired unwatched
            </Button>
            {undo && (
              <div className="season-popover-undo">
                <Button
                  id="season-undo"
                  aria-disabled={mutation.isPending}
                  onClick={() => {
                    if (!mutation.isPending) mutation.mutate("undo");
                  }}
                >
                  Undo change
                </Button>
              </div>
            )}
            {mutation.error && (
              <p role="alert">Could not update the season. Try again.</p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
