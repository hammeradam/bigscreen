import { useState } from "react";
import { UserRound } from "lucide-react";
import type { CastMember, Media } from "../../types";
import { image } from "../../lib/tmdb";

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
  const members: CastMember[] | undefined = media.castMembers?.length
    ? media.castMembers
    : media.cast?.map((name) => ({ name }));
  if (!members?.length) return null;
  return (
    <section className="cast-section" aria-labelledby="cast-heading">
      <h2 id="cast-heading">Cast</h2>
      <ul className="cast-grid">
        {members.slice(0, 12).map((member, index) => (
          <li className="cast-member" key={`${member.name}-${index}`}>
            <CastPortrait member={member} />
            <div className="cast-info">
              <strong>{member.name}</strong>
              {member.character && <span>{member.character}</span>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
