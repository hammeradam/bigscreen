import { useEffect, useState, type ReactNode } from "react";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createAppQueryClient } from "../data/queryClient";
import {
  createCatalogPersister,
  catalogPersistenceAge,
  catalogPersistenceBuster,
} from "../data/catalogPersistence";

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createAppQueryClient);
  const [persister] = useState(createCatalogPersister);
  useEffect(() => {
    const flush = () => {
      void persister.flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
      flush();
    };
  }, [persister]);
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        buster: catalogPersistenceBuster,
        maxAge: catalogPersistenceAge,
        dehydrateOptions: {
          shouldDehydrateQuery: (query) =>
            query.queryKey[0] === "catalog" && query.state.status === "success",
          shouldDehydrateMutation: () => false,
        },
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
