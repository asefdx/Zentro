"use client";

import Link from "next/link";
import { useState } from "react";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Pagination } from "@/components/common/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrders } from "@/lib/api/hooks";
import type { Order } from "@/lib/api/types";
import { formatMoney } from "@/lib/format";
import { OrderStatusBadge } from "./order-status-badge";

const date = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export function OrderRow({ order }: { order: Order }) {
  const count = order.items.reduce((n, i) => n + i.quantity, 0);
  return (
    <li>
      <Link href={`/orders/${order.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 transition-colors hover:border-primary">
        <div className="min-w-0">
          <p className="font-mono text-sm font-semibold">{order.orderNumber}</p>
          <p className="text-xs text-muted-foreground">
            {date(order.createdAt)} · {count} {count === 1 ? "item" : "items"}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <OrderStatusBadge status={order.orderStatus} />
          <span className="font-bold text-primary">{formatMoney(order.total)}</span>
        </div>
      </Link>
    </li>
  );
}

export function OrderList() {
  const [page, setPage] = useState(1);
  const orders = useOrders(page);

  if (orders.isPending) {
    return (
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-20 w-full rounded-2xl" />
        ))}
      </div>
    );
  }
  if (orders.isError) return <ErrorState description={orders.error.message} onRetry={() => orders.refetch()} />;
  const { items, meta } = orders.data;
  if (meta.total === 0) {
    return <EmptyState title="No orders yet" description="When you place an order it will show up here." actionLabel="Start shopping" actionHref="/products" />;
  }
  return (
    <>
      <ul className="space-y-3">{items.map((o) => <OrderRow key={o.id} order={o} />)}</ul>
      <Pagination page={meta.page} totalPages={meta.totalPages} onPageChange={setPage} />
    </>
  );
}
