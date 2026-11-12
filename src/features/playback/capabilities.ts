export const providerCapabilities = {
  native: { requiresSource: true, recordsProgress: true },
  cinezo: { requiresSource: false, recordsProgress: false },
  vidy: { requiresSource: false, recordsProgress: false },
  vidlink: { requiresSource: false, recordsProgress: false },
  vidsrc: { requiresSource: false, recordsProgress: false },
} as const;
