"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus, ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAddToCart, useMe } from "@/lib/api/hooks";

export function AddToCart({ productId, slug, stock }: { productId: string; slug: string; stock: number }) {
  const router = useRouter();
  const me = useMe();
  const add = useAddToCart();
  const [quantity, setQuantity] = useState(1);
  const max = Math.min(stock, 99);

  if (stock === 0) {
    return (
      <Button size="lg" disabled className="w-full sm:w-auto">
        Out of stock
      </Button>
    );
  }

  function onAdd() {
    if (!me.data) {
      toast.info("Please sign in to add items to your cart");
      router.push(`/login?next=${encodeURIComponent(`/products/${slug}`)}`);
      return;
    }
    add.mutate(
      { productId, quantity },
      {
        onSuccess: () => toast.success("Added to cart", { action: { label: "View cart", onClick: () => router.push("/cart") } }),
        onError: (e) => toast.error(e.message),
      },
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center rounded-full border">
        <Button variant="ghost" size="icon" aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => setQuantity((q) => q - 1)}>
          <Minus className="size-4" />
        </Button>
        <span className="w-10 text-center font-medium" aria-live="polite">{quantity}</span>
        <Button variant="ghost" size="icon" aria-label="Increase quantity" disabled={quantity >= max} onClick={() => setQuantity((q) => q + 1)}>
          <Plus className="size-4" />
        </Button>
      </div>
      <Button size="lg" onClick={onAdd} disabled={add.isPending} className="flex-1 sm:flex-none">
        <ShoppingCart className="size-4" /> {add.isPending ? "Adding…" : "Add to cart"}
      </Button>
    </div>
  );
}
