import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { storage } from "../../lib/storage";
import type { Media } from "../../types";
import type { CatalogClient } from "../../lib/tmdb";
import { Button, Card, Shelf } from "../../components/UI";
export function FollowedShows({
  client,
  open,
}: {
  client: CatalogClient;
  open: (media: Media) => void;
}) {
  const [limit, setLimit] = useState(12);
  const follows = useQuery({
    queryKey: ["library", "show-follows"],
    queryFn: () => storage.showFollows(),
  });
  const ids = (follows.data ?? [])
    .filter((f) => f.following)
    .map((f) => f.seriesId)
    .sort((a, b) => a - b);
  const visible = ids.slice(0, limit);
  const result = useQuery({
    queryKey: [
      "catalog",
      client.scope,
      client.language,
      "followed-titles",
      visible,
    ],
    enabled: client.live && visible.length > 0,
    staleTime: 6 * 3600_000,
    queryFn: async ({ signal }) => {
      const items = new Map<number, Media>();
      const queue = [...visible];
      await Promise.all(
        [0, 1].map(async () => {
          while (queue.length) {
            const id = queue.shift()!;
            const fallback: Media = {
              id,
              type: "tv",
              title: `Show ${id}`,
              overview: "",
              year: "",
              poster: null,
              backdrop: null,
              genres: [],
            };
            try {
              items.set(id, await client.details(fallback, { signal }));
            } catch {
              items.set(id, fallback);
            }
          }
        }),
      );
      return visible.map((id) => items.get(id)!);
    },
  });
  if (!ids.length) return null;
  return (
    <div>
      <Shelf title="Following" subtitle="Your shows and episode progress">
        {(
          result.data ??
          visible.map((id) => ({
            id,
            type: "tv" as const,
            title: `Show ${id}`,
            overview: "",
            year: "",
            poster: null,
            backdrop: null,
            genres: [],
          }))
        ).map((media) => (
          <Card
            key={media.id}
            media={media}
            id={`following-${media.id}`}
            open={() => open(media)}
            client={client}
          />
        ))}
      </Shelf>
      {ids.length > limit && (
        <Button
          id="following-more"
          onClick={() => setLimit((value) => value + 12)}
        >
          More followed shows
        </Button>
      )}
    </div>
  );
}
