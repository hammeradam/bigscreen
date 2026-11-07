export type PendingSeek = { position: number; at: number };

export const pendingSeekHoldMs = 1500;
export const pendingSeekToleranceSeconds = 2;

function wholeSeconds(seconds: number) {
  return Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
}

export function formatTime(seconds: number): string {
  const whole = wholeSeconds(seconds);
  const minutes = Math.floor(whole / 60);
  const tail = String(whole % 60).padStart(2, "0");
  return minutes >= 60
    ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:${tail}`
    : `${minutes}:${tail}`;
}

export function describeTime(seconds: number): string {
  const whole = wholeSeconds(seconds);
  const units = [
    [Math.floor(whole / 3600), "hour"],
    [Math.floor((whole % 3600) / 60), "minute"],
    [whole % 60, "second"],
  ] as const;
  return (
    units
      .filter(([value]) => value > 0)
      .map(([value, unit]) => `${value} ${unit}${value === 1 ? "" : "s"}`)
      .join(", ") || "0 seconds"
  );
}

export function clampSeek(position: number, duration: number): number {
  const max = Math.max(0, Math.floor(duration || 0));
  return Math.max(0, Math.min(max, Math.floor(position)));
}

export function seekDisplay(input: {
  time: number;
  duration: number;
  dragging: boolean;
  pending: PendingSeek | null;
  now: number;
}): { value: number; pending: PendingSeek | null } {
  let pending = input.pending;
  const value = clampSeek(input.time, input.duration);
  if (input.dragging) return { value, pending };
  if (pending) {
    const age = input.now - pending.at;
    if (
      age < pendingSeekHoldMs &&
      Math.abs(input.time - pending.position) > pendingSeekToleranceSeconds
    )
      return { value: clampSeek(pending.position, input.duration), pending };
    pending = null;
  }
  return { value, pending };
}
