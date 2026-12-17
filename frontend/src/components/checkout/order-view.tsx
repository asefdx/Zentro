"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { OrderStatusBadge } from "@/components/account/order-status-badge";
import { ConfirmationDialog } from "@/components/common/confirmation-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api/client";
import { useCancelOrder, useMe, useOrder } from "@/lib/api/hooks";
import { formatMoney } from "@/lib/format";

export function OrderView({ id }: { id: string }) {
  const me = useMe();
  const order = useOrder(id);
  const cancel = useCancelOrder();
  const justPlaced = useSearchParams().get("placed") === "1";
  const [confirmCancel, setConfirmCancel] = useState(false);

  if (me.isPending || (me.data && order.isPending)) return <Skeleton className="h-96 w-full rounded-2xl" />;
  if (!me.data) {
    return <EmptyState title="Sign in to see your order" actionLabel="Sign in" actionHref={`/login?next=/orders/${id}`} />;
  }
  if (order.error instanceof ApiError && (order.error.status === 404 || order.error.status === 400)) {
    return <EmptyState title="Order not found" description="This order does not exist or is not yours." actionLabel="Continue shopping" actionHref="/products" />;
  }
  if (order.isError) return <ErrorState description={order.error.message} onRetry={() => order.refetch()} />;
  const o = order.data;
  if (!o) return null;
  const a = o.shippingAddress;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-col items-center gap-2 rounded-2xl border bg-card p-6 text-center">
        {justPlaced && o.orderStatus === "PENDING" ? (
          <>
            <CheckCircle2 className="size-12 text-green-600" />
            <h1 className="text-2xl font-bold">Thank you! Your order is placed</h1>
          </>
        ) : (
          <h1 className="text-2xl font-bold">Order details</h1>
        )}
        <p className="text-sm text-muted-foreground">
          Order number <span className="font-mono font-semibold text-foreground">{o.orderNumber}</span>
        </p>
        <p className="flex flex-wrap items-center justify-center gap-2 text-sm text-muted-foreground">
          <OrderStatusBadge status={o.orderStatus} />
          <span>Cash on Delivery ({o.paymentStatus === "PAID" ? "paid" : "pay when it arrives"})</span>
        </p>
        {o.orderStatus === "PENDING" && (
          <Button variant="outline" size="sm" className="mt-2" onClick={() => setConfirmCancel(true)} disabled={cancel.isPending}>
            {cancel.isPending ? "Cancelling…" : "Cancel order"}
          </Button>
        )}
      </div>

      <section className="rounded-2xl border bg-card p-5">
        <h2 className="mb-3 text-lg font-bold">Items</h2>
        <ul className="divide-y">
          {o.items.map((i) => (
            <li key={i.id} className="flex justify-between gap-3 py-2 text-sm">
              <span>{i.quantity} × {i.productName} <span className="text-muted-foreground">({formatMoney(i.productPrice)} each)</span></span>
              <span className="font-medium">{formatMoney(i.subtotal)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-3 space-y-1 border-t pt-3 text-sm">
          <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{formatMoney(o.subtotal)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Shipping</dt><dd>{formatMoney(o.shippingFee)}</dd></div>
          <div className="flex justify-between text-base font-bold"><dt>Total to pay</dt><dd className="text-primary">{formatMoney(o.total)}</dd></div>
        </dl>
      </section>

      <section className="rounded-2xl border bg-card p-5 text-sm">
        <h2 className="mb-2 text-lg font-bold">Delivery address</h2>
        <p className="font-medium">{a.recipientName} · {a.phone}</p>
        <p className="text-muted-foreground">{a.streetAddress}, {a.area}, {a.district}, {a.division}</p>
      </section>

      <div className="flex flex-wrap gap-2">
        <Link href="/products" className={buttonVariants()}>Continue shopping</Link>
        <Link href="/account/orders" className={buttonVariants({ variant: "outline" })}>All my orders</Link>
      </div>

      <ConfirmationDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title="Cancel this order?"
        description="The items go back to stock and you will not be charged. This cannot be undone."
        confirmLabel="Cancel order"
        destructive
        onConfirm={() =>
          cancel.mutate(o.id, {
            onSuccess: () => toast.success("Order cancelled"),
            onError: (e) => toast.error(e.message),
          })
        }
      />
    </div>
  );
}
