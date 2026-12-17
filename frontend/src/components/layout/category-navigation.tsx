import Link from "next/link";
import { categories } from "@/lib/mock-data";

export function CategoryNavigation() {
  return (
    <nav aria-label="Categories" className="border-t bg-background">
      <ul className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-2 text-sm font-medium [scrollbar-width:none]">
        {categories.map((c) => (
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
