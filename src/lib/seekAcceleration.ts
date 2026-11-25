// Media seconds travelled, independent of animation-frame cadence. The grace
// period keeps a tap precise; longer holds ramp from 40x to 600x over four seconds.
export function seekDistance(heldMs: number): number {
  const seconds = Math.max(0, heldMs - 400) / 1000;
  const ramp = Math.min(seconds, 4);
  return 10 + 40 * ramp + 70 * ramp * ramp + 600 * Math.max(0, seconds - 4);
}
