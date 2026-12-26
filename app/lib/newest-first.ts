/**
 * Newest product first, by the date it was added. The owner's rule for every
 * New Arrivals and Featured list, on the website and in the app (AGENTS.md).
 * A product without a date counts as newest; ties keep their order.
 */
export function newestFirst<T extends { createdAt?: string }>(products: readonly T[]): T[] {
  const time = (p: T) => {
    const t = Date.parse(p.createdAt ?? "");
    return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
  };
  return [...products].sort((a, b) => time(b) - time(a));
}

/** The order of `/api/products`, for Android builds up to 34: Featured first, then the rest, each newest first. */
export function featuredFirst<T extends { createdAt?: string; featured?: boolean }>(products: readonly T[]): T[] {
  const sorted = newestFirst(products);
  return [...sorted.filter((p) => p.featured === true), ...sorted.filter((p) => p.featured !== true)];
}
