import { useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, UserRound } from "lucide-react";
import type { CastMember, Media } from "../../types";
import { image } from "../../lib/tmdb";
import { Button } from "../../components/UI";

function CastPortrait({ member }: { member: CastMember }) {
  const src = image(member.profile, "w185");
  const [failedSrc, setFailedSrc] = useState<string>();
  return (
    <div className="cast-portrait" aria-hidden="true">
      {src && failedSrc !== src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <UserRound />
      )}
    </div>
  );
}

export function CastShowcase({ media }: { media: Media }) {
  const [expanded, setExpanded] = useState(false);
  const [preview, setPreview] = useState<{
    height: number;
    fadeStart: number;
    firstRow: number;
  }>();
  const gridRef = useRef<HTMLUListElement>(null);
  const listId = useId();
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const measure = () => {
      const items = Array.from(grid.children);
      const top = grid.getBoundingClientRect().top;
      const secondIndex = items.findIndex(
        (item) => item.getBoundingClientRect().top > top + 1,
      );
      if (secondIndex < 0) {
        setPreview(undefined);
        return;
      }
      const second = items[secondIndex].getBoundingClientRect();
      setPreview({
        height: second.top - top + second.height * 0.8,
        fadeStart: second.top - top - 8,
        firstRow: secondIndex,
      });
    };
    measure();
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(measure);
    observer?.observe(grid);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [media.castMembers, media.cast]);
  const members: CastMember[] | undefined = media.castMembers?.length
    ? media.castMembers
    : media.cast?.map((name) => ({ name }));
  if (!members?.length) return null;
  return (
    <section className="cast-section" aria-labelledby="cast-heading">
      <h2 id="cast-heading">Cast</h2>
      <div
        className="cast-preview"
        style={
          !expanded && preview
            ? {
                height: preview.height,
                maskImage: `linear-gradient(to bottom, black ${preview.fadeStart}px, transparent 100%)`,
                WebkitMaskImage: `linear-gradient(to bottom, black ${preview.fadeStart}px, transparent 100%)`,
              }
            : undefined
        }
      >
        <ul className="cast-grid" id={listId} ref={gridRef}>
          {members.slice(0, 12).map((member, index) => (
            <li
              className="cast-member"
              key={`${member.name}-${index}`}
              aria-hidden={
                !expanded && preview && index >= preview.firstRow
                  ? true
                  : undefined
              }
            >
              <CastPortrait member={member} />
              <div className="cast-info">
                <strong>{member.name}</strong>
                {member.character && <span>{member.character}</span>}
              </div>
            </li>
          ))}
        </ul>
      </div>
      {preview && (
        <div className="cast-toggle">
          <Button
            id="cast-expand"
            aria-expanded={expanded}
            aria-controls={listId}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? (
              <>
                Show less <ChevronUp aria-hidden="true" />
              </>
            ) : (
              <>
                Show all cast <ChevronDown aria-hidden="true" />
              </>
            )}
          </Button>
        </div>
      )}
    </section>
  );
}
