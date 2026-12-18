"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { OrderStatusBadge } from "@/components/account/order-status-badge";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Pagination } from "@/components/common/pagination";
import { useAdminOrders } from "@/lib/api/admin-hooks";
import type { OrderStatus } from "@/lib/api/types";
import { formatMoney } from "@/lib/format";
import { formatDateTime, ORDER_STATUSES, PageHeader, SearchInput, StatusFilter, Table, TableSkeleton, td, th, useDebouncedValue } from "./admin-common";

function parseStatus(value: string | null): OrderStatus | undefined {
  return ORDER_STATUSES.find((s) => s === value);
}

export function OrdersView() {
  const router = useRouter();
  const params = useSearchParams();
  // The status filter lives in the URL so the dashboard can link to it and Back keeps it.
  const status = parseStatus(params.get("status"));
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebouncedValue(search.trim());

  const orders = useAdminOrders({ page, status, q: q || undefined });

  function changeStatus(next: OrderStatus | undefined) {
    setPage(1);
    router.replace(next ? `/admin/orders?status=${next}` : "/admin/orders");
  }

  return (
    <div>
      <PageHeader title="Orders" description="Newest first. Open an order to change its status." />
      <div className="mb-4 space-y-3">
        <StatusFilter value={status} onChange={changeStatus} />
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          label="Search orders"
          placeholder="Order number, customer name, email or phone"
        />
      </div>

      {orders.isPending ? (
        <TableSkeleton />
      ) : orders.isError ? (
        <ErrorState description={orders.error.message} onRetry={() => orders.refetch()} />
      ) : orders.data.meta.total === 0 ? (
        <EmptyState
          title={q || status ? "No orders match" : "No orders yet"}
          description={q || status ? "Try a different search or status." : "Orders appear here as soon as customers check out."}
        />
      ) : (
        <>
          <Table label="Orders">
            <thead className="border-b bg-muted/40">
              <tr>
                <th className={th}>Order</th>
                <th className={th}>Customer</th>
                <th className={th}>Date</th>
                <th className={th}>Status</th>
                <th className={`${th} text-right`}>Total</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {orders.data.items.map((o) => (
                <tr key={o.id} className="hover:bg-muted/30">
                  <td className={td}>
                    <Link href={`/admin/orders/${o.id}`} className="font-mono font-semibold text-primary hover:underline">
                      {o.orderNumber}
                    </Link>
                    <p className="text-xs text-muted-foreground">{o.itemCount} {o.itemCount === 1 ? "item" : "items"}</p>
                  </td>
                  <td className={td}>
                    <p className="font-medium">{o.customer.name}</p>
                    <p className="text-xs text-muted-foreground">{o.customer.email}</p>
                  </td>
                  <td className={`${td} whitespace-nowrap text-muted-foreground`}>{formatDateTime(o.createdAt)}</td>
                  <td className={td}>
                    <OrderStatusBadge status={o.orderStatus} />
                    <p className="mt-1 text-xs text-muted-foreground">{o.paymentStatus === "PAID" ? "Paid" : "Unpaid"}</p>
                  </td>
                  <td className={`${td} text-right font-semibold`}>{formatMoney(o.total)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p className="mt-2 text-xs text-muted-foreground">{orders.data.meta.total} {orders.data.meta.total === 1 ? "order" : "orders"}</p>
          <Pagination page={orders.data.meta.page} totalPages={orders.data.meta.totalPages} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
