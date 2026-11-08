export const seekStep = (heldMs: number): number =>
  heldMs >= 3000 ? 40 : heldMs >= 1000 ? 20 : 10;
