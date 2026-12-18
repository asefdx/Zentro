"use client";

import { useProducts } from "@/lib/api/catalog";
import { ProductGrid } from "./product-grid";

/** Other products from the same category. Hidden if there are none or they cannot be loaded. */
export function RelatedProducts({ categorySlug, excludeId }: { categorySlug: string; excludeId: string }) {
  // One extra, because the product being viewed may be among the results.
  const { data } = useProducts({ category: categorySlug, limit: 5 });
  const related = (data?.items ?? []).filter((p) => p.id !== excludeId).slice(0, 4);
  if (related.length === 0) return null;
  return (
    <section aria-labelledby="related">
      <h2 id="related" className="mb-4 text-xl font-bold">Related products</h2>
      <ProductGrid products={related} />
    </section>
  );
}
