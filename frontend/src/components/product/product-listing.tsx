"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SlidersHorizontal } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { ProductGridSkeleton } from "@/components/common/loading-skeleton";
import { Pagination } from "@/components/common/pagination";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { PRODUCT_SORTS, useCategories, useProducts } from "@/lib/api/catalog";
import { ProductFilters, type FilterValues } from "./product-filters";
import { ProductGrid } from "./product-grid";

const PAGE_SIZE = 12;

/** Reads the filters from the URL and shows the matching page of products from the API. */
export function ProductListing() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const q = params.get("q")?.trim() ?? "";
  const category = params.get("category") ?? "";
  const minPrice = params.get("minPrice") ?? "";
  const maxPrice = params.get("maxPrice") ?? "";
  const onSale = params.get("onSale") === "true";
  const sortParam = params.get("sort") ?? "newest";
  const sort = PRODUCT_SORTS.some((s) => s.value === sortParam) ? sortParam : "newest";
  const page = Math.max(1, Math.floor(Number(params.get("page"))) || 1);

  function update(changes: Record<string, string>) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!("page" in changes)) next.delete("page");
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  const categories = useCategories();
  const result = useProducts({ q, category, minPrice, maxPrice, sort, page, limit: PAGE_SIZE, onSale });
  const meta = result.data?.meta;
  const items = result.data?.items;

  // A bookmarked page number that no longer exists (e.g. fewer products now): go to the last page.
  useEffect(() => {
    if (meta && page > meta.totalPages && meta.total > 0) {
      const next = new URLSearchParams(params.toString());
      if (meta.totalPages > 1) next.set("page", String(meta.totalPages));
      else next.delete("page");
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    }
  }, [meta, page, params, pathname, router]);

  const values: FilterValues = { category, minPrice, maxPrice };
  const categoryName = categories.data?.find((c) => c.slug === category)?.name;
  const title = q
    ? `Results for "${q}"`
    : category
      ? (categoryName ?? "Products")
      : onSale
        ? "Hot deals"
        : "All products";

  const filters = <ProductFilters key={`${category}-${minPrice}-${maxPrice}`} values={values} onChange={(v) => update({ ...v })} />;

  return (
    <div className="grid gap-8 lg:grid-cols-[240px_1fr]">
      <aside className="hidden lg:block">{filters}</aside>
      <div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{title}</h1>
            <p className="text-sm text-muted-foreground" aria-live="polite">{meta ? `${meta.total} ${meta.total === 1 ? "product" : "products"}` : "\u00a0"}</p>
          </div>
          <div className="flex items-center gap-2">
            <Sheet>
              <SheetTrigger render={<Button variant="outline" className="lg:hidden" />}>
                <SlidersHorizontal className="size-4" /> Filters
              </SheetTrigger>
              <SheetContent side="left" className="w-80 overflow-y-auto">
                <SheetHeader>
                  <SheetTitle>Filters</SheetTitle>
                </SheetHeader>
                <div className="px-4 pb-6">{filters}</div>
              </SheetContent>
            </Sheet>
            <label className="flex items-center gap-2 text-sm">
              <span className="sr-only sm:not-sr-only">Sort by</span>
              <select
                value={sort}
                onChange={(e) => update({ sort: e.target.value === "newest" ? "" : e.target.value })}
                className="h-9 rounded-lg border bg-background px-3 text-sm"
              >
                {PRODUCT_SORTS.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
        {result.isPending ? (
          <ProductGridSkeleton count={PAGE_SIZE} />
        ) : result.isError ? (
          <ErrorState
            title="Could not load products"
            description={result.error.message}
            onRetry={() => result.refetch()}
          />
        ) : items && items.length === 0 ? (
          <EmptyState
            title="No products found"
            description="Try a different search or clear your filters."
            actionLabel="Clear filters"
            actionHref="/products"
          />
        ) : (
          <div className={result.isPlaceholderData ? "opacity-60 transition-opacity" : "transition-opacity"}>
            <ProductGrid products={items ?? []} />
            <Pagination
              page={meta?.page ?? 1}
              totalPages={meta?.totalPages ?? 1}
              onPageChange={(n) => update({ page: n === 1 ? "" : String(n) })}
            />
          </div>
        )}
      </div>
    </div>
  );
}
