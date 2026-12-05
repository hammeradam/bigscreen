import { useEffect, useLayoutEffect, useRef } from "react";
import { focusById } from "../../lib/remote";
import { SkipForward, X } from "lucide-react";
import { Button } from "../../components/UI";
import { useLatest } from "../../app/useLatest";
export function SkipIntroButton({
  autoFocus,
  onSkip,
  onDismiss,
  onFocusChange,
  restoreFocus,
}: {
  autoFocus: boolean;
  onSkip: () => void;
  onDismiss: () => void;
  onFocusChange: (focused: boolean) => void;
  restoreFocus: () => void;
}) {
  const actions = useRef<HTMLDivElement>(null);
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
      if (actions.current?.contains(document.activeElement))
        callbacks.current.restoreFocus();
    },
    [callbacks],
  );
  return (
    <div
      ref={actions}
      className="player-intro-actions"
      onFocus={() => onFocusChange(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          onFocusChange(false);
      }}
    >
      <Button id="player-skip-intro" className="primary" onClick={onSkip}>
        <SkipForward aria-hidden="true" />
        <span>Skip intro</span>
      </Button>
      <Button
        id="player-dismiss-intro"
        className="player-dismiss-intro"
        aria-label="Dismiss Skip intro"
        onClick={onDismiss}
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}
