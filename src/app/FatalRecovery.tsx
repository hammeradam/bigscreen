import { useEffect, useRef } from "react";

/** Recovery owns its input lifecycle because App has already unmounted. */
export function FatalRecovery({ reload }: { reload: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    button.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" && event.keyCode !== 13) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) reload();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [reload]);
  return (
    <main className="boot">
      <h1>CineSphere needs a fresh start.</h1>
      <p>Your saved collection is still on this device.</p>
      <button ref={button} data-focus="recovery-reload" onClick={reload}>
        Reload app
      </button>
    </main>
  );
}
