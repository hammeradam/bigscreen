import { isDirectHost } from "../../platform/runtime";
import { BrowserPreviewWebPlayer } from "./BrowserPreviewWebPlayer";
import { DirectCursorPlayer } from "./DirectCursorPlayer";
import type { WebPlayerProps } from "./webPlayerProps";
export function WebPlayer(props: WebPlayerProps) {
  return isDirectHost() ? (
    <DirectCursorPlayer {...props} />
  ) : (
    <BrowserPreviewWebPlayer {...props} />
  );
}
