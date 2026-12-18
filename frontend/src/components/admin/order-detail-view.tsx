"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { OrderStatusBadge, statusLabel } from "@/components/account/order-status-badge";
import { ConfirmationDialog } from "@/components/common/confirmation-dialog";
import { ErrorState } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminOrder, useChangeOrderStatus } from "@/lib/api/admin-hooks";
import { ApiError } from "@/lib/api/client";
import type { OrderStatus } from "@/lib/api/types";
import { formatMoney } from "@/lib/format";
import { formatDateTime } from "./admin-common";

export function OrderDetailView({ id }: { id: string }) {
  const order = useAdminOrder(id);
  const change = useChangeOrderStatus();
  const [confirmCancel, setConfirmCancel] = useState(false);

  if (order.isPending) return <Skeleton className="h-96 w-full rounded-2xl" aria-busy="true" />;
  if (order.isError) {
    const notFound = order.error instanceof ApiError && order.error.status === 404;
    return (
      <div>
        <BackLink />
        <ErrorState
          title={notFound ? "Order not found" : "Could not load the order"}
          description={notFound ? "There is no order with this id." : order.error.message}
          onRetry={notFound ? undefined : () => order.refetch()}
        />
      </div>
    );
  }
  const o = order.data;
  const address = o.shippingAddress;

  function move(status: OrderStatus) {
    change.mutate(
      { id, status },
      {
        onSuccess: () => toast.success(`Order is now ${statusLabel(status)}`),
        onError: (e) => toast.error(e.message),
      },
    );
  }

  const forward = o.nextStatuses.filter((s) => s !== "CANCELLED");
  const canCancel = o.nextStatuses.includes("CANCELLED");

  return (
    <div>
      <BackLink />
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-mono text-xl font-bold">{o.orderNumber}</h2>
          <p className="text-sm text-muted-foreground">Placed {formatDateTime(o.createdAt)}</p>
        </div>
        <div className="flex items-center gap-2">
          <OrderStatusBadge status={o.orderStatus} />
          <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">
            {o.paymentStatus === "PAID" ? "Paid" : "Unpaid"} · Cash on Delivery
          </span>
        </div>
      </div>

      <section className="mb-6 rounded-2xl border bg-card p-4" aria-labelledby="actions">
        <h3 id="actions" className="mb-3 font-semibold">Update status</h3>
        {o.nextStatuses.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            This order is {statusLabel(o.orderStatus).toLowerCase()} and can no longer be changed.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {forward.map((s) => (
              <Button key={s} disabled={change.isPending} onClick={() => move(s)}>
                Mark as {statusLabel(s)}
              </Button>
            ))}
            {canCancel && (
              <Button variant="destructive" disabled={change.isPending} onClick={() => setConfirmCancel(true)}>
                Cancel order
              </Button>
            )}
          </div>
        )}
        {o.orderStatus === "SHIPPED" && (
          <p className="mt-3 text-xs text-muted-foreground">A shipped order can no longer be cancelled. Delivering it marks the cash payment as received.</p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <section className="min-w-0 rounded-2xl border bg-card p-4" aria-labelledby="items">
          <h3 id="items" className="mb-3 font-semibold">Items</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm" aria-label="Order items">
              <thead>
                <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                  <th className="py-2 pr-2 font-semibold">Product</th>
                  <th className="px-2 py-2 text-right font-semibold">Price</th>
                  <th className="px-2 py-2 text-right font-semibold">Qty</th>
                  <th className="py-2 pl-2 text-right font-semibold">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {o.items.map((i) => (
                  <tr key={i.id}>
                    <td className="py-2.5 pr-2">
                      {i.productId ? (
                        <Link href={`/admin/products/${i.productId}`} className="font-medium hover:text-primary hover:underline">{i.productName}</Link>
                      ) : (
                        <span className="font-medium">{i.productName}</span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-right">{formatMoney(i.productPrice)}</td>
                    <td className="px-2 py-2.5 text-right">{i.quantity}</td>
                    <td className="py-2.5 pl-2 text-right font-medium">{formatMoney(i.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="mt-4 ml-auto max-w-xs space-y-1 text-sm">
            <Row label="Subtotal" value={formatMoney(o.subtotal)} />
            <Row label="Shipping" value={formatMoney(o.shippingFee)} />
            <div className="flex justify-between border-t pt-2 text-base font-bold">
              <dt>Total</dt>
              <dd className="text-primary">{formatMoney(o.total)}</dd>
            </div>
          </dl>
        </section>

        <div className="space-y-6">
          <section className="rounded-2xl border bg-card p-4" aria-labelledby="customer">
            <h3 id="customer" className="mb-2 font-semibold">Customer</h3>
            <p className="font-medium">
              <Link href={`/admin/customers/${o.customer.id}`} className="hover:text-primary hover:underline">{o.customer.name}</Link>
            </p>
            <p className="text-sm text-muted-foreground">{o.customer.email}</p>
            {o.customer.phone && <p className="text-sm text-muted-foreground">{o.customer.phone}</p>}
          </section>
          <section className="rounded-2xl border bg-card p-4" aria-labelledby="address">
            <h3 id="address" className="mb-2 font-semibold">Deliver to</h3>
            <address className="space-y-0.5 text-sm not-italic">
              <p className="font-medium">{address.recipientName}</p>
              <p>{address.phone}</p>
              <p>{address.streetAddress}</p>
              <p>{address.area}, {address.district}</p>
              <p>{address.division}</p>
            </address>
            <p className="mt-2 text-xs text-muted-foreground">Saved with the order: later profile changes do not alter it.</p>
          </section>
        </div>
      </div>

      <ConfirmationDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title={`Cancel order ${o.orderNumber}?`}
        description="The customer's order is cancelled and the items go back into stock. This cannot be undone."
        confirmLabel="Yes, cancel order"
        destructive
        onConfirm={() => move("CANCELLED")}
      />
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/admin/orders" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" /> All orders
    </Link>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
