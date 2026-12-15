import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MoreHorizontal, X } from "lucide-react";
import { isBackKey } from "../../lib/keys";
import { Button, Modal } from "../../components/UI";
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
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: KeyboardEvent) => {
      if (!isBackKey(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setOpen(false);
    };
    document.addEventListener("keydown", dismiss, true);
    return () => document.removeEventListener("keydown", dismiss, true);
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
    <>
      <Button
        id="season-options"
        className="show-icon-button"
        aria-label="Season actions"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <MoreHorizontal aria-hidden="true" />
      </Button>
      {open && (
        <Modal
          label="Season actions"
          initial="season-watch"
          onClose={() => setOpen(false)}
        >
          <div className="season-popup-heading">
            <div>
              <h2>Season actions</h2>
              <p>{seasonName}</p>
            </div>
            <Button
              id="season-close"
              aria-label="Close season actions"
              className="show-icon-button"
              onClick={() => setOpen(false)}
            >
              <X aria-hidden="true" />
            </Button>
          </div>
          <div
            className="season-actions"
            role="group"
            aria-label="Season history"
          >
            <Button
              id="season-watch"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate("watch")}
            >
              Mark aired episodes watched
            </Button>
            <Button
              id="season-unwatch"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate("unwatch")}
            >
              Mark aired episodes unwatched
            </Button>
            {undo && (
              <Button
                id="season-undo"
                disabled={mutation.isPending}
                onClick={() => mutation.mutate("undo")}
              >
                Undo season change
              </Button>
            )}
            {mutation.error && (
              <p role="alert">Could not update the season. Try again.</p>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
