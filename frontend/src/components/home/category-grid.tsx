"use client";

import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { useCategories } from "@/lib/api/catalog";

export function CategoryGrid() {
  const { data, isPending, isError } = useCategories();
  // Without categories the section is simply left out; the rest of the page still works.
  if (isError) return null;
  return (
    <section aria-labelledby="shop-by-category">
      <h2 id="shop-by-category" className="mb-4 text-xl font-bold">Shop by category</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {isPending
          ? Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-[54px] rounded-2xl" />)
          : data?.map((c) => (
              <Link
                key={c.id}
                href={`/products?category=${c.slug}`}
                className="rounded-2xl border bg-card p-4 text-center text-sm font-medium transition-colors hover:border-primary hover:bg-accent hover:text-accent-foreground"
              >
                {c.name}
              </Link>
            ))}
      </div>
    </section>
  );
}
