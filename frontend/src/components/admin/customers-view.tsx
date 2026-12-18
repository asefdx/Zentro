"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { OrderStatusBadge } from "@/components/account/order-status-badge";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Pagination } from "@/components/common/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminCustomer, useAdminCustomers } from "@/lib/api/admin-hooks";
import { ApiError } from "@/lib/api/client";
import { formatMoney } from "@/lib/format";
import { formatDate, formatDateTime, PageHeader, SearchInput, Table, TableSkeleton, td, th, useDebouncedValue } from "./admin-common";

export function CustomersView() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebouncedValue(search.trim());
  const customers = useAdminCustomers({ page, q: q || undefined });

  return (
    <div>
      <PageHeader title="Customers" description="Newest first. Total spent does not include cancelled orders." />
      <div className="mb-4">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          label="Search customers"
          placeholder="Name, email or phone"
        />
      </div>

      {customers.isPending ? (
        <TableSkeleton />
      ) : customers.isError ? (
        <ErrorState description={customers.error.message} onRetry={() => customers.refetch()} />
      ) : customers.data.meta.total === 0 ? (
        <EmptyState
          title={q ? "No customers match" : "No customers yet"}
          description={q ? "Try a different search." : "Customers appear here after they register."}
        />
      ) : (
        <>
          <Table label="Customers">
            <thead className="border-b bg-muted/40">
              <tr>
                <th className={th}>Customer</th>
                <th className={th}>Phone</th>
                <th className={th}>Joined</th>
                <th className={`${th} text-right`}>Orders</th>
                <th className={`${th} text-right`}>Total spent</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {customers.data.items.map((c) => (
                <tr key={c.id} className="hover:bg-muted/30">
                  <td className={td}>
                    <Link href={`/admin/customers/${c.id}`} className="font-medium text-primary hover:underline">{c.name}</Link>
                    <p className="text-xs text-muted-foreground">{c.email}</p>
                  </td>
                  <td className={`${td} text-muted-foreground`}>{c.phone ?? "—"}</td>
                  <td className={`${td} whitespace-nowrap text-muted-foreground`}>{formatDate(c.createdAt)}</td>
                  <td className={`${td} text-right`}>{c.orderCount}</td>
                  <td className={`${td} text-right font-semibold`}>{formatMoney(c.totalSpent)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p className="mt-2 text-xs text-muted-foreground">{customers.data.meta.total} {customers.data.meta.total === 1 ? "customer" : "customers"}</p>
          <Pagination page={customers.data.meta.page} totalPages={customers.data.meta.totalPages} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}

export function CustomerDetailView({ id }: { id: string }) {
  const customer = useAdminCustomer(id);
  const back = (
    <Link href="/admin/customers" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" /> All customers
    </Link>
  );

  if (customer.isPending) return <Skeleton className="h-80 w-full rounded-2xl" aria-busy="true" />;
  if (customer.isError) {
    const notFound = customer.error instanceof ApiError && customer.error.status === 404;
    return (
      <div>
        {back}
        <ErrorState
          title={notFound ? "Customer not found" : "Could not load the customer"}
          description={notFound ? "There is no customer with this id." : customer.error.message}
          onRetry={notFound ? undefined : () => customer.refetch()}
        />
      </div>
    );
  }
  const c = customer.data;

  return (
    <div>
      {back}
      <div className="mb-5">
        <h2 className="text-xl font-bold">{c.name}</h2>
        <p className="text-sm text-muted-foreground">Customer since {formatDate(c.createdAt)}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-sm text-muted-foreground">Contact</p>
          <p className="mt-1 break-all text-sm font-medium">{c.email}</p>
          <p className="text-sm text-muted-foreground">{c.phone ?? "No phone number"}</p>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-sm text-muted-foreground">Orders</p>
          <p className="mt-1 text-2xl font-bold">{c.orderCount}</p>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-sm text-muted-foreground">Total spent</p>
          <p className="mt-1 text-2xl font-bold text-primary">{formatMoney(c.totalSpent)}</p>
          <p className="text-xs text-muted-foreground">Cancelled orders not counted</p>
        </div>
      </div>

      <section className="mt-6" aria-labelledby="recent-orders">
        <h3 id="recent-orders" className="mb-3 font-semibold">Recent orders</h3>
        {c.recentOrders.length === 0 ? (
          <EmptyState title="No orders yet" description="This customer has not placed an order." />
        ) : (
          <ul className="space-y-3">
            {c.recentOrders.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/orders/${o.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 hover:border-primary">
                  <div>
                    <p className="font-mono text-sm font-semibold">{o.orderNumber}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(o.createdAt)} · {o.itemCount} {o.itemCount === 1 ? "item" : "items"}</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <OrderStatusBadge status={o.orderStatus} />
                    <span className="font-bold text-primary">{formatMoney(o.total)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
