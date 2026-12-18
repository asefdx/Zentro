"use client";

import Link from "next/link";
import { ErrorState } from "@/components/common/error-state";
import { ProductGridSkeleton } from "@/components/common/loading-skeleton";
import { ProductGrid } from "@/components/product/product-grid";
import { useProducts, type ProductFilterParams } from "@/lib/api/catalog";

/** A titled row of products on the home page, loaded from the API. */
export function ProductSection({
  id,
  title,
  filters,
  viewAllHref,
}: {
  id: string;
  title: string;
  filters: ProductFilterParams;
  viewAllHref: string;
}) {
  const { data, isPending, isError, error, refetch } = useProducts(filters);

  // A section with nothing to show (e.g. no product is on sale right now) is left out.
  if (data && data.items.length === 0) return null;

  return (
    <section aria-labelledby={id}>
      <div className="mb-4 flex items-end justify-between">
        <h2 id={id} className="text-xl font-bold">{title}</h2>
        <Link href={viewAllHref} className="text-sm font-medium text-primary hover:underline">View all</Link>
      </div>
      {isPending ? (
        <ProductGridSkeleton count={filters.limit ?? 8} />
      ) : isError ? (
        <ErrorState title="Could not load products" description={error.message} onRetry={() => refetch()} />
      ) : (
        <ProductGrid products={data.items} />
      )}
    </section>
  );
}
