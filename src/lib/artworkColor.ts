export function artworkColor(pixels: Uint8ClampedArray): string | undefined {
  let weight = 0;
  const total = [0, 0, 0];
  for (let i = 0; i < pixels.length; i += 4) {
    const channels = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const high = Math.max(...channels);
    const low = Math.min(...channels);
    if (pixels[i + 3] < 128 || high < 24 || low > 220) continue;
    const contribution = 1 + (high - low) / 64;
    channels.forEach((value, channel) => {
      total[channel] += value * contribution;
    });
    weight += contribution;
  }
  if (!weight) return;
  // Limit the tint to a dark surface so light text remains readable.
  return total
    .map((value, channel) =>
      Math.round([8, 14, 20][channel] + (value / weight) * 0.08),
    )
    .join(", ");
}
