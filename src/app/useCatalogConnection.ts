import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CatalogClient } from "../lib/tmdb";
import { catalogKeys } from "../features/catalog/queries";
import type { CatalogError } from "../lib/catalogRecovery";
type CatalogFailureDetail = { error: CatalogError; client: object };
export function useCatalogConnection(
  token: string,
  language: string,
  catalogScope: string,
) {
  const queryClient = useQueryClient();
  const [connectionFailure, setConnectionFailure] = useState<CatalogError>();
  const [offline, setOffline] = useState(!navigator.onLine);
  const [catalogRevision, setCatalogRevision] = useState(0);
  const client = useMemo(() => {
    // Explicit recovery starts a fresh client even with unchanged credentials.
    void catalogRevision;
    return new CatalogClient({ token, language }, catalogScope);
  }, [token, language, catalogRevision, catalogScope]);
  const recoverCatalog = useCallback(() => {
    setConnectionFailure(undefined);
    setOffline(!navigator.onLine);
    void queryClient.invalidateQueries({ queryKey: catalogKeys.root });
    setCatalogRevision((value) => value + 1);
  }, [queryClient]);
  useEffect(() => {
    const failed = (event: Event) => {
      const detail = (event as CustomEvent<CatalogFailureDetail>).detail;
      if (detail.client === client) setConnectionFailure(detail.error);
    };
    const succeeded = (event: Event) => {
      const detail = (event as CustomEvent<{ client: object; path: string }>)
        .detail;
      if (detail.client === client)
        setConnectionFailure((previous) =>
          previous?.path === detail.path ? undefined : previous,
        );
    };
    const disconnected = () => setOffline(true);
    const connected = () => {
      setOffline(false);
      setConnectionFailure(undefined);
      void queryClient.invalidateQueries({ queryKey: catalogKeys.root });
      setCatalogRevision((value) => value + 1);
    };
    window.addEventListener("catalog-failure", failed);
    window.addEventListener("catalog-success", succeeded);
    window.addEventListener("offline", disconnected);
    window.addEventListener("online", connected);
    return () => {
      window.removeEventListener("catalog-failure", failed);
      window.removeEventListener("catalog-success", succeeded);
      window.removeEventListener("offline", disconnected);
      window.removeEventListener("online", connected);
    };
  }, [client, queryClient]);
  useEffect(() => setConnectionFailure(undefined), [token]);
  return {
    client,
    catalogRevision,
    connectionFailure,
    offline,
    recoverCatalog,
  };
}
