import Link from "next/link";
import { ShoppingCart } from "lucide-react";

// Static for Phase 2; the live count is connected in Phase 7/11.
export function CartButton({ count = 0 }: { count?: number }) {
  return (
    <Link
      href="/cart"
      aria-label={`Cart, ${count} items`}
      className="relative grid size-10 place-items-center rounded-full transition-colors hover:bg-accent"
    >
      <ShoppingCart className="size-5" />
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold text-primary-foreground">
          {count}
        </span>
      )}
    </Link>
  );
}
