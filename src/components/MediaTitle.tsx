import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { titleLogoQuery } from "../features/catalog/queries";
import { image, type CatalogClient } from "../lib/tmdb";
import type { Media } from "../types";
import { mediaKey } from "../types";
import {
  isTitleLogoFailed,
  isTitleLogoReady,
  markTitleLogoFailed,
  markTitleLogoReady,
  preloadTitleLogo,
} from "./titleLogo";

export function MediaTitle({
  client,
  media,
}: {
  client: CatalogClient;
  media: Media;
}) {
  const { title } = media;
  const { data } = useQuery(titleLogoQuery(client, media));
  const src = image(media.logo || data);
  const [loaded, setLoaded] = useState<string>();
  useEffect(() => preloadTitleLogo(src), [src]);
  const ready =
    !!src &&
    !isTitleLogoFailed(src) &&
    (loaded === src || isTitleLogoReady(src));
  return (
    <h1 className="spotlight-title" aria-label={title}>
      <span
        className="spotlight-title-text"
        data-ready={ready ? "" : undefined}
      >
        {title}
      </span>
      {src && (
        <img
          key={src}
          className="spotlight-logo"
          src={src}
          alt=""
          data-media={mediaKey(media)}
          data-ready={ready ? "" : undefined}
          onLoad={() => {
            markTitleLogoReady(src);
            setLoaded(src);
          }}
          onError={() => {
            markTitleLogoFailed(src);
            setLoaded(undefined);
          }}
        />
      )}
    </h1>
  );
}
