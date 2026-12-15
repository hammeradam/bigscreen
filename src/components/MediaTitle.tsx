import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { image, type CatalogClient } from "../lib/tmdb";
import type { Media } from "../types";

export function MediaTitle({
  client,
  media,
}: {
  client: CatalogClient;
  media: Media;
}) {
  const { type, id, title } = media;
  const { data } = useQuery({
    queryKey: ["spotlight-logo", client.scope, client.language, type, id],
    queryFn: ({ signal }) => client.titleLogo(type, id, signal),
    enabled: client.live && !media.logo,
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
  const src = image(media.logo || data);
  const [loaded, setLoaded] = useState<string>();
  const ready = src && loaded === src;
  return (
    <h1 aria-label={title}>
      {!ready && title}
      {src && (
        <img
          key={src}
          className="spotlight-logo"
          src={src}
          alt=""
          hidden={!ready}
          onLoad={() => setLoaded(src)}
          onError={() => setLoaded(undefined)}
        />
      )}
    </h1>
  );
}
