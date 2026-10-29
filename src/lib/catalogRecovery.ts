export type CatalogFailure =
  "credentials" | "network" | "service" | "rate-limit";
export class CatalogError extends Error {
  path?: string;
  constructor(
    public kind: CatalogFailure,
    message: string,
  ) {
    super(message);
  }
}
export function announceFailure(error: CatalogError, client: object) {
  window.dispatchEvent(
    new CustomEvent("catalog-failure", { detail: { error, client } }),
  );
}
