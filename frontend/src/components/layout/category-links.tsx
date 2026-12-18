"use client";

import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { useCategories } from "@/lib/api/catalog";

/**
 * Category links for the mobile menu and the footer. If the categories cannot load, nothing is
 * shown: navigation chrome should never replace the page with an error, and the main content
 * has its own error state.
 */
export function CategoryLinks({
  variant,
  limit,
}: {
  variant: "menu" | "footer";
  limit?: number;
}) {
  const { data, isPending } = useCategories();

  if (isPending) {
    return (
      <div className="space-y-2" aria-hidden>
        {Array.from({ length: limit ?? 5 }).map((_, i) => (
          <Skeleton key={i} className="h-5 w-24" />
        ))}
      </div>
    );
  }

  const categories = (data ?? []).slice(0, limit);
  return (
    <ul className={variant === "menu" ? "flex flex-col gap-1" : "space-y-2 text-sm text-muted-foreground"}>
      {categories.map((c) => (
        <li key={c.id}>
          <Link
            href={`/products?category=${c.slug}`}
            className={variant === "menu" ? "block rounded-lg px-3 py-2 hover:bg-accent" : "hover:text-primary"}
          >
            {c.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
