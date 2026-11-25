const listeners = new Set<() => void>();
export function subscribeEpisodeHistory(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function publishEpisodeHistory() {
  for (const listener of listeners) listener();
}
