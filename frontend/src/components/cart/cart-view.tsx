"use client";

import Link from "next/link";
import Image from "next/image";
import { AlertTriangle, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";
import { ConfirmationDialog } from "@/components/common/confirmation-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCart, useMe, useRemoveCartItem, useUpdateCartItem } from "@/lib/api/hooks";
import type { CartLine } from "@/lib/api/types";
import { formatMoney } from "@/lib/format";

const money = formatMoney;

export function CartView() {
  const me = useMe();
  const cart = useCart();
  const update = useUpdateCartItem();
  const remove = useRemoveCartItem();
  const [toRemove, setToRemove] = useState<CartLine | null>(null);

  if (me.isPending || (me.data && cart.isPending)) return <CartSkeleton />;

  if (!me.data) {
    return (
      <EmptyState
        title="Sign in to see your cart"
        description="Your cart is saved to your account, so it will be here on any device."
        actionLabel="Sign in"
        actionHref="/login?next=/cart"
      />
    );
  }

  if (cart.isError) {
    return <ErrorState description={cart.error.message} onRetry={() => cart.refetch()} />;
  }

  const data = cart.data;
  if (!data) return <CartSkeleton />;
  if (data.items.length === 0) {
    return (
      <EmptyState
        title="Your cart is empty"
        description="Add something you like and it will show up here."
        actionLabel="Continue shopping"
        actionHref="/products"
      />
    );
  }

  const busy = update.isPending || remove.isPending;

  function changeQuantity(line: CartLine, quantity: number) {
    update.mutate({ id: line.id, quantity }, { onError: (e) => toast.error(e.message) });
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
      <section aria-label="Cart items" className="space-y-3">
        {data.hasIssues && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            Some items need your attention. They are not included in the total until you fix them.
          </div>
        )}
        <ul className="space-y-3">
          {data.items.map((line) => (
            <li key={line.id} className="flex gap-3 rounded-2xl border bg-card p-3 sm:gap-4 sm:p-4">
              <Link href={`/products/${line.product.slug}`} className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-muted sm:size-24">
                <Image
                  src={line.product.image ?? "/placeholder-product.svg"}
                  alt={line.product.name}
                  fill
                  sizes="96px"
                  className="object-cover"
                />
              </Link>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/products/${line.product.slug}`} className="line-clamp-2 text-sm font-medium hover:text-primary sm:text-base">
                    {line.product.name}
                  </Link>
                  <button
                    type="button"
                    onClick={() => setToRemove(line)}
                    aria-label={`Remove ${line.product.name}`}
                    className="rounded-full p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <p className="text-sm text-muted-foreground">{money(line.unitPrice)} each</p>
                {!line.available && (
                  <p role="alert" className="text-sm font-medium text-destructive">{line.issue}</p>
                )}
                <div className="mt-auto flex items-center justify-between gap-2">
                  <div className="flex items-center rounded-full border">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Decrease quantity"
                      disabled={busy || line.quantity <= 1}
                      onClick={() => changeQuantity(line, line.quantity - 1)}
                    >
                      <Minus className="size-3.5" />
                    </Button>
                    <span className="w-8 text-center text-sm font-medium" aria-live="polite">{line.quantity}</span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Increase quantity"
                      disabled={busy || line.quantity >= Math.min(line.product.stock, 99)}
                      onClick={() => changeQuantity(line, line.quantity + 1)}
                    >
                      <Plus className="size-3.5" />
                    </Button>
                  </div>
                  <p className="font-bold text-primary">{money(line.lineTotal)}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <aside className="h-fit space-y-4 rounded-2xl border bg-card p-5 lg:sticky lg:top-40">
        <h2 className="text-lg font-bold">Order summary</h2>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Items ({data.totalItems})</dt>
            <dd>{money(data.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Shipping</dt>
            <dd className="text-muted-foreground">Calculated at checkout</dd>
          </div>
        </dl>
        <div className="flex justify-between border-t pt-3 text-base font-bold">
          <span>Subtotal</span>
          <span className="text-primary">{money(data.subtotal)}</span>
        </div>
        {data.hasIssues ? (
          <Button size="lg" className="w-full" disabled>
            <ShoppingBag className="size-4" /> Checkout
          </Button>
        ) : (
          <Link href="/checkout" className={`${buttonVariants({ size: "lg" })} w-full`}>
            <ShoppingBag className="size-4" /> Checkout
          </Link>
        )}
        <p className="text-center text-xs text-muted-foreground">
          {data.hasIssues ? "Fix the items marked above to continue." : "Cash on Delivery. Shipping is added at the next step."}
        </p>
        <Link href="/products" className={`${buttonVariants({ variant: "outline" })} w-full`}>
          Continue shopping
        </Link>
      </aside>

      <ConfirmationDialog
        open={toRemove !== null}
        onOpenChange={(open) => !open && setToRemove(null)}
        title="Remove this item?"
        description={toRemove ? `“${toRemove.product.name}” will be removed from your cart.` : ""}
        confirmLabel="Remove"
        destructive
        onConfirm={() => {
          if (toRemove) {
            remove.mutate(toRemove.id, {
              onSuccess: () => toast.success("Item removed"),
              onError: (e) => toast.error(e.message),
            });
          }
        }}
      />
    </div>
  );
}

function CartSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-28 w-full rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-64 w-full rounded-2xl" />
    </div>
  );
}
