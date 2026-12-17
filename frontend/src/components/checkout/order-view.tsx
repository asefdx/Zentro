"use client";

import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api/client";
import { useMe, useOrder } from "@/lib/api/hooks";
import { formatMoney } from "@/lib/format";

const STATUS_LABEL: Record<string, string> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  PROCESSING: "Processing",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export function OrderView({ id }: { id: string }) {
  const me = useMe();
  const order = useOrder(id);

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
        <CheckCircle2 className="size-12 text-green-600" />
        <h1 className="text-2xl font-bold">Thank you! Your order is placed</h1>
        <p className="text-sm text-muted-foreground">
          Order number <span className="font-mono font-semibold text-foreground">{o.orderNumber}</span>
        </p>
        <p className="text-sm text-muted-foreground">
          Status: <span className="font-medium text-foreground">{STATUS_LABEL[o.orderStatus] ?? o.orderStatus}</span> ·
          Payment: Cash on Delivery ({o.paymentStatus === "PAID" ? "paid" : "pay when it arrives"})
        </p>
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

      <Link href="/products" className={`${buttonVariants()} w-full sm:w-auto`}>Continue shopping</Link>
    </div>
  );
}
