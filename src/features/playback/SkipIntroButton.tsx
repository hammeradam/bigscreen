import { useEffect, useLayoutEffect } from "react";
import { focusById } from "../../lib/remote";
import { SkipForward } from "lucide-react";
import { Button } from "../../components/UI";
import { useLatest } from "../../app/useLatest";
export function SkipIntroButton({
  autoFocus,
  onSkip,
  onFocusChange,
  restoreFocus,
}: {
  autoFocus: boolean;
  onSkip: () => void;
  onFocusChange: (focused: boolean) => void;
  restoreFocus: () => void;
}) {
  const callbacks = useLatest({ onFocusChange, restoreFocus });
  useEffect(() => {
    if (!autoFocus) return;
    // Dialog cleanup restores focus first when an intro appears after a menu.
    const timer = window.setTimeout(() => focusById("player-skip-intro"), 0);
    return () => window.clearTimeout(timer);
  }, [autoFocus]);
  useLayoutEffect(
    () => () => {
      callbacks.current.onFocusChange(false);
      if (
        (document.activeElement as HTMLElement)?.dataset.focus ===
        "player-skip-intro"
      )
        callbacks.current.restoreFocus();
    },
    [callbacks],
  );
  return (
    <Button
      id="player-skip-intro"
      className="primary player-skip-intro"
      onClick={onSkip}
      onFocus={() => onFocusChange(true)}
      onBlur={() => onFocusChange(false)}
    >
      <SkipForward aria-hidden="true" />
      <span>Skip intro</span>
    </Button>
  );
}
