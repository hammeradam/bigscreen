import { QueryClient } from "@tanstack/react-query";

/** One cache per application lifecycle; callers own its disposal. */
export function createAppQueryClient(): QueryClient {
  const client = new QueryClient();
  client.setQueryDefaults(["catalog"], {
    staleTime: 30 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  return client;
}
