"use client";

import Link from "next/link";
import { AlertTriangle, Banknote, Package, ShoppingBag, Users } from "lucide-react";
import { OrderStatusBadge, statusLabel } from "@/components/account/order-status-badge";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminStats } from "@/lib/api/admin-hooks";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { formatDateTime, ORDER_STATUSES, PageHeader } from "./admin-common";

function StatCard({ label, value, hint, icon: Icon, highlight }: { label: string; value: string; hint?: string; icon: typeof Banknote; highlight?: boolean }) {
  return (
    <div className="rounded-2xl border bg-card p-4">
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>{label}</span>
        <Icon className="size-4" />
      </div>
      <p className={cn("mt-2 text-2xl font-bold", highlight && "text-primary")}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function DashboardView() {
  const stats = useAdminStats();

  if (stats.isPending) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading dashboard">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }
  if (stats.isError) return <ErrorState description={stats.error.message} onRetry={() => stats.refetch()} />;
  const s = stats.data;
  const pending = s.orders.byStatus.PENDING;

  return (
    <div>
      <PageHeader title="Dashboard" description="Revenue counts every order that is not cancelled (Cash on Delivery orders included, even before they are paid)." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Revenue today" value={formatMoney(s.revenue.today)} icon={Banknote} highlight />
        <StatCard label="Last 7 days" value={formatMoney(s.revenue.last7Days)} icon={Banknote} />
        <StatCard label="Last 30 days" value={formatMoney(s.revenue.last30Days)} icon={Banknote} />
        <StatCard label="All time" value={formatMoney(s.revenue.total)} icon={Banknote} />
        <StatCard label="Orders" value={String(s.orders.total)} hint={pending > 0 ? `${pending} waiting to be confirmed` : "Nothing waiting"} icon={ShoppingBag} />
        <StatCard label="Customers" value={String(s.customers)} icon={Users} />
        <StatCard label="Active products" value={String(s.products.active)} hint={`${s.products.inactive} inactive`} icon={Package} />
        <StatCard label="Low stock" value={String(s.lowStock.length)} hint={`${s.lowStockThreshold} or fewer left`} icon={AlertTriangle} />
      </div>

      <section className="mt-6 rounded-2xl border bg-card p-4" aria-labelledby="by-status">
        <h3 id="by-status" className="mb-3 font-semibold">Orders by status</h3>
        <ul className="flex flex-wrap gap-2">
          {ORDER_STATUSES.map((st) => (
            <li key={st}>
              <Link
                href={`/admin/orders?status=${st}`}
                className="flex items-center gap-2 rounded-full border px-3 py-1 text-sm hover:bg-accent"
              >
                {statusLabel(st)} <span className="font-bold">{s.orders.byStatus[st]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border bg-card p-4" aria-labelledby="recent">
          <div className="mb-3 flex items-center justify-between">
            <h3 id="recent" className="font-semibold">Recent orders</h3>
            <Link href="/admin/orders" className="text-sm font-medium text-primary hover:underline">View all</Link>
          </div>
          {s.recentOrders.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No orders yet.</p>
          ) : (
            <ul className="divide-y">
              {s.recentOrders.map((o) => (
                <li key={o.id}>
                  <Link href={`/admin/orders/${o.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 hover:text-primary">
                    <span>
                      <span className="block font-mono text-sm font-semibold">{o.orderNumber}</span>
                      <span className="text-xs text-muted-foreground">{o.customerName} · {formatDateTime(o.createdAt)}</span>
                    </span>
                    <span className="flex items-center gap-3">
                      <OrderStatusBadge status={o.orderStatus} />
                      <span className="font-semibold">{formatMoney(o.total)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border bg-card p-4" aria-labelledby="low">
          <h3 id="low" className="mb-3 font-semibold">Low stock</h3>
          {s.lowStock.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Every active product has more than {s.lowStockThreshold} in stock.</p>
          ) : (
            <ul className="divide-y">
              {s.lowStock.map((p) => (
                <li key={p.id}>
                  <Link href={`/admin/products/${p.id}`} className="flex items-center justify-between gap-2 py-2.5 hover:text-primary">
                    <span className="truncate text-sm font-medium">{p.name}</span>
                    <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold", p.stock === 0 ? "bg-destructive/10 text-destructive" : "bg-amber-100 text-amber-800")}>
                      {p.stock === 0 ? "Out of stock" : `${p.stock} left`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
