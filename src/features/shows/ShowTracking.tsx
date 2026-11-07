import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff, Heart } from "lucide-react";
import { Button } from "../../components/UI";
import { storage } from "../../lib/storage";
import { CatalogClient } from "../../lib/tmdb";
import type { Media, Progress } from "../../types";
import { deriveShowProgress } from "./progress";
const followsKey = ["library", "show-follows"] as const;
export function ShowTracking({
  media,
  client,
  progress,
}: {
  media: Media;
  client: CatalogClient;
  progress: Progress[];
}) {
  const queryClient = useQueryClient();
  const follows = useQuery({
    queryKey: followsKey,
    queryFn: () => storage.showFollows(),
  });
  const follow = follows.data?.find((item) => item.seriesId === media.id);
  const following = follow?.following ?? false;
  const mutation = useMutation({
    mutationFn: ({
      following,
      reminders,
    }: {
      following: boolean;
      reminders: boolean;
    }) => storage.setShowFollow(media.id, following, reminders),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: followsKey });
      await queryClient.invalidateQueries({ queryKey: ["show-reminders"] });
    },
  });
  const history = useQuery({
    queryKey: [
      "library",
      "episode-history",
      progress.map((p) => `${p.key}:${p.updatedAt}:${p.watched}`).join("|"),
    ],
    queryFn: () => storage.episodeHistory(),
  });
  const schedule = useQuery({
    queryKey: [
      "catalog",
      client.scope,
      client.language,
      "show-schedule",
      media.id,
    ],
    queryFn: ({ signal }) => client.showSchedule(media.id, { signal }),
    enabled: following && client.live,
    staleTime: 6 * 3600_000,
    retry: 1,
  });
  const today = new Date();
  const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const summary = schedule.data
    ? deriveShowProgress(
        schedule.data,
        new Set(history.data?.filter((e) => e.watched).map((e) => e.key)),
        date,
      )
    : null;
  return (
    <>
      <Button
        id="show-follow"
        className={`show-icon-button${following ? " selected" : ""}`}
        aria-label={following ? "Unfollow show" : "Follow show"}
        aria-pressed={following}
        aria-disabled={mutation.isPending || follows.isPending}
        onClick={() => {
          if (mutation.isPending || follows.isPending) return;
          mutation.mutate({ following: !following, reminders: !following });
        }}
      >
        <Heart aria-hidden="true" fill={following ? "currentColor" : "none"} />
      </Button>
      {following && (
        <Button
          id="show-reminders-toggle"
          className={`show-icon-button${follow?.remindersEnabled ? " selected" : ""}`}
          aria-label={
            follow?.remindersEnabled ? "Reminders on" : "Reminders off"
          }
          aria-pressed={follow?.remindersEnabled ?? false}
          aria-disabled={mutation.isPending}
          onClick={() => {
            if (mutation.isPending) return;
            mutation.mutate({
              following: true,
              reminders: !follow?.remindersEnabled,
            });
          }}
        >
          {follow?.remindersEnabled ? (
            <Bell aria-hidden="true" />
          ) : (
            <BellOff aria-hidden="true" />
          )}
        </Button>
      )}
      {mutation.error && (
        <p className="show-tracking-status" role="alert">
          Could not save following. Try again.
        </p>
      )}
      {following && (
        <p className="show-tracking-status" aria-live="polite">
          {schedule.isPending
            ? "Checking episode dates…"
            : summary?.next
              ? `${summary.airedUnwatched} aired unwatched · Next: S${summary.next.season} · E${summary.next.number}`
              : summary?.upcoming
                ? `Next episode expected ${summary.upcoming.airDate}`
                : summary?.state === "ended"
                  ? "All known episodes watched · Series ended"
                  : summary?.state === "date-unknown"
                    ? "Next episode date unknown"
                    : summary
                      ? "Caught up with known episodes"
                      : "Episode dates unavailable."}
        </p>
      )}
      {following && schedule.error && (
        <Button
          id="show-schedule-retry"
          className="show-schedule-retry"
          onClick={() => void schedule.refetch()}
        >
          Retry episode dates
        </Button>
      )}
    </>
  );
}
