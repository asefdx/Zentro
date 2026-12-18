"use client";

import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { useCategories } from "@/lib/api/catalog";

export function CategoryNavigation() {
  const { data, isPending } = useCategories();
  return (
    <nav aria-label="Categories" className="border-t bg-background">
      <ul className="mx-auto flex min-h-11 max-w-7xl gap-1 overflow-x-auto px-4 py-2 text-sm font-medium [scrollbar-width:none]">
        {isPending &&
          Array.from({ length: 8 }).map((_, i) => (
            <li key={i} className="shrink-0 px-3 py-1.5" aria-hidden>
              <Skeleton className="h-4 w-16" />
            </li>
          ))}
        {data?.map((c) => (
          <li key={c.id} className="shrink-0">
            <Link
              href={`/products?category=${c.slug}`}
              className="rounded-full px-3 py-1.5 text-foreground/80 transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              {c.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
