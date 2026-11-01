import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createLibraryCommands,
  savedQuery,
  progressQuery,
} from "../data/library";
import type { Episode, Media } from "../types";
export function useLibrary() {
  const client = useQueryClient();
  const commands = useMemo(() => createLibraryCommands(client), [client]);
  const saved = useQuery(savedQuery());
  const progress = useQuery(progressQuery());
  const toggle = useMutation({
    mutationKey: ["library", "toggle-saved"],
    mutationFn: commands.toggleSaved,
  });
  const watched = useMutation({
    mutationKey: ["library", "watched"],
    mutationFn: ({ media, episode }: { media: Media; episode?: Episode }) =>
      commands.markWatched(media, episode),
  });
  const removed = useMutation({
    mutationKey: ["library", "remove-progress"],
    mutationFn: commands.removeProgress,
  });
  const marked = useMutation({
    mutationKey: ["library", "watch-progress"],
    mutationFn: commands.watchProgress,
  });
  const undo = useMutation({
    mutationKey: ["library", "undo"],
    mutationFn: commands.undoRemove,
  });
  return {
    saved: saved.data ?? [],
    progress: progress.data ?? [],
    load: commands.load,
    updateProgress: commands.publishProgress,
    toggleSaved: toggle.mutateAsync,
    markWatched: watched.mutateAsync,
    removeProgress: removed.mutateAsync,
    watchProgress: marked.mutateAsync,
    undoRemove: undo.mutateAsync,
  };
}
