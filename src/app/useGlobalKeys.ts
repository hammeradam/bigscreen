import { useEffect } from "react";
import { isBackKey, isTextEntry } from "../lib/keys";
import { moveFocus } from "../lib/remote";
import { useLatest } from "./useLatest";
const directions: Record<number, "left" | "right" | "up" | "down"> = {
  37: "left",
  38: "up",
  39: "right",
  40: "down",
};
export function useGlobalKeys(back: () => void) {
  const backRef = useLatest(back);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const code = event.keyCode;
      if (isBackKey(event)) {
        event.preventDefault();
        if (!event.repeat) backRef.current();
        return;
      }
      const input = isTextEntry(document.activeElement);
      if (directions[code]) {
        if (input && (code === 37 || code === 39)) return;
        event.preventDefault();
        moveFocus(directions[code]);
        return;
      }
      if (code === 13 && !input) {
        event.preventDefault();
        if (!event.repeat) (document.activeElement as HTMLElement)?.click();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [backRef]);
}
