import { isDirectHost } from "../../platform/runtime";
import { DirectCursorPlayer } from "./DirectCursorPlayer";
import { LegacyWebPlayer } from "./LegacyWebPlayer";
import type { WebPlayerProps } from "./webPlayerProps";
export function WebPlayer(props: WebPlayerProps) {
  return isDirectHost() ? (
    <DirectCursorPlayer {...props} />
  ) : (
    <LegacyWebPlayer {...props} />
  );
}
