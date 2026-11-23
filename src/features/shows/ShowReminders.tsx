import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "../../components/UI";
import { storage } from "../../lib/storage";
import { isDirectHost } from "../../platform/runtime";
import type { Media } from "../../types";
import {
  dismissShowReminder,
  ReminderConflictError,
  reminderRequest,
  syncShowReminders,
  visibleReminderInbox,
} from "./reminderSync";
const key = ["show-reminders"] as const;
export function ShowReminders({ open }: { open?: (media: Media) => void }) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      const cached = await visibleReminderInbox(await storage.reminderInbox());
      if (!isDirectHost())
        return { configured: false, inbox: cached, error: "" };
      try {
        const status = await reminderRequest("status");
        return {
          configured: status.configured === true,
          inbox: status.configured ? await syncShowReminders() : cached,
          error: "",
        };
      } catch (error) {
        return {
          configured: true,
          inbox: cached,
          error:
            error instanceof ReminderConflictError
              ? error.message
              : "Could not refresh reminders. Saved reminders are shown.",
          conflict: error instanceof ReminderConflictError,
        };
      }
    },
    refetchInterval: 15 * 60_000,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
  const mutation = useMutation({
    mutationFn: async (seriesId: number) => {
      await dismissShowReminder(seriesId);
      try {
        await syncShowReminders();
      } catch {
        /* Dismissal stays queued for retry. */
      }
    },
    onSuccess: () => {
      return client.invalidateQueries({ queryKey: key });
    },
  });
  const value = query.data;
  if (!value?.inbox.items.length && !value?.error) return null;
  return (
    <section aria-label="New episodes">
      <h2>New episodes</h2>
      {value?.error && <p role="status">{value.error}</p>}
      {value && "conflict" in value && value.conflict && (
        <Button
          id="reminder-reconcile"
          onClick={async () => {
            await storage.reconcileReminderConflicts();
            await client.invalidateQueries({ queryKey: ["library"] });
            await query.refetch();
          }}
        >
          Use server reminder settings
        </Button>
      )}
      {mutation.error && (
        <p role="alert">
          Could not save that change. Check the service address and try again.
        </p>
      )}
      {[...new Set(value?.inbox.items.map((item) => item.seriesId))].map(
        (seriesId) => {
          const items = value!.inbox.items
            .filter((item) => item.seriesId === seriesId)
            .sort((a, b) => a.season - b.season || a.episode - b.episode);
          const first = items[0];
          return (
            <section
              key={seriesId}
              aria-label={first.seriesTitle || `Show ${seriesId}`}
            >
              <h3>
                {first.seriesTitle || `Show ${seriesId}`} · {items.length} new{" "}
                {items.length === 1 ? "episode" : "episodes"}
              </h3>
              {open && (
                <Button
                  id={`reminder-open-${seriesId}`}
                  onClick={() =>
                    open({
                      id: seriesId,
                      type: "tv",
                      title: first.seriesTitle || `Show ${seriesId}`,
                      overview: "",
                      year: "",
                      genres: [],
                      poster: null,
                      backdrop: null,
                    })
                  }
                >
                  Show details
                </Button>
              )}
              {items.map((item) => (
                <div key={item.episodeId} className="actions">
                  <p>
                    S{item.season} · E{item.episode} · Aired {item.airDate}
                  </p>
                  <Button
                    id={`reminder-dismiss-${item.episodeId}`}
                    disabled={mutation.isPending}
                    onClick={() => mutation.mutate(item.episodeId)}
                  >
                    Dismiss reminder
                  </Button>
                </div>
              ))}
            </section>
          );
        },
      )}
      {value?.configured && (
        <Button
          id="reminder-refresh"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          Refresh reminders
        </Button>
      )}
    </section>
  );
}
