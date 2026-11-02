export type PendingSeek = { position: number; at: number };

export const pendingSeekHoldMs = 1500;
export const pendingSeekToleranceSeconds = 2;

export function formatTime(seconds: number): string {
  const whole = Math.floor(seconds || 0);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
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
