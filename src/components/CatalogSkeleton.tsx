type Layout = "home" | "posters" | "episodes";

export function CatalogSkeleton({
  layout = "posters",
  label = "Loading titles…",
}: {
  layout?: Layout;
  label?: string;
}) {
  return (
    <div
      className={`catalog-skeleton catalog-skeleton-${layout}`}
      role="status"
    >
      <p className="catalog-skeleton-status">{label}</p>
      <div aria-hidden="true">
        {layout === "home" && (
          <div className="catalog-skeleton-hero">
            <div className="catalog-skeleton-copy">
              <div className="skeleton-line skeleton-heading" />
              <div className="skeleton-line skeleton-short" />
              <div className="skeleton-line" />
              <div className="skeleton-line" />
              <div className="skeleton-action" />
            </div>
          </div>
        )}
        {layout === "home" && (
          <div className="skeleton-line skeleton-shelf-heading" />
        )}
        <div className="catalog-skeleton-grid">
          {Array.from({ length: layout === "episodes" ? 4 : 6 }, (_, index) => (
            <div className="catalog-skeleton-card" key={index}>
              <div className="skeleton-art" />
              <div className="skeleton-line" />
              <div className="skeleton-line skeleton-short" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
