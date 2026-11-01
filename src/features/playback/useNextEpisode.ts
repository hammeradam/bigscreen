import { useEffect, useState } from "react";
import type { Episode } from "../../types";
export function useNextEpisode({
  ended,
  next,
  autoplay,
  onNext,
}: {
  ended: boolean;
  next?: Episode;
  autoplay: boolean;
  onNext: () => void;
}) {
  const [countdown, setCountdown] = useState(15);
  const [cancelledNext, setCancelledNext] = useState(false);
  useEffect(() => {
    if (!ended || !next || !autoplay || cancelledNext) return;
    const timer = setInterval(
      () => setCountdown((value) => Math.max(0, value - 1)),
      1000,
    );
    return () => clearInterval(timer);
  }, [ended, next, autoplay, cancelledNext]);
  useEffect(() => {
    if (ended && next && countdown === 0 && !cancelledNext && !document.hidden)
      onNext();
  }, [ended, next, countdown, cancelledNext, onNext]);
  useEffect(() => {
    const hide = () => {
      if (document.hidden) setCancelledNext(true);
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);
  const reset = () => {
    setCountdown(15);
    setCancelledNext(false);
  };
  return { countdown, cancelledNext, setCancelledNext, reset };
}
