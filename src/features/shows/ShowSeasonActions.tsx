import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "../../components/UI";
import { storage } from "../../lib/storage";
import type { Episode, Media } from "../../types";
import { validAirDate } from "./progress";
export function ShowSeasonActions({
  media,
  episodes,
}: {
  media: Media;
  episodes: Episode[];
}) {
  const client = useQueryClient();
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
      className="actions season-actions"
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
  );
}
