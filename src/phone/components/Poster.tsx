import { useEffect, useState } from "react";
import { Film } from "lucide-react";

/** Decorative artwork always accompanies a visible title. Reserve its shape on failure. */
export function Poster({
  src,
  className = "",
  eager = false,
}: {
  src?: string;
  className?: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return (
    <span className={`phone-poster ${className}`} aria-hidden="true">
      {src && !failed ? (
        <img
          src={src}
          alt=""
          loading={eager ? "eager" : "lazy"}
          onError={() => setFailed(true)}
        />
      ) : (
        <Film size={24} aria-hidden="true" />
      )}
    </span>
  );
}
