// Automatic loading starts once focus reaches the row before the last loaded
// row. Keeping the rule here lets the grid and its tests agree on partial rows.
export function shouldPrefetch(
  focusedIndex: number,
  loadedCount: number,
  columns: number,
): boolean {
  if (columns < 1 || loadedCount < 1) return false;
  if (focusedIndex < 0 || focusedIndex >= loadedCount) return false;
  const penultimateRow = Math.max(0, Math.ceil(loadedCount / columns) - 2);
  return Math.floor(focusedIndex / columns) >= penultimateRow;
}
