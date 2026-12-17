"use client";

import Link from "next/link";
import { MapPin, Package, UserRound } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe, useOrders } from "@/lib/api/hooks";
import { OrderRow } from "./order-list";

export function Overview() {
  const me = useMe();
  const orders = useOrders(1, 3);
  const total = orders.data?.meta.total;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border bg-card p-5">
        <h2 className="text-xl font-bold">Hello, {me.data?.name}</h2>
        <p className="text-sm text-muted-foreground">{me.data?.email}</p>
        <p className="mt-2 text-sm">
          {total === undefined ? "…" : total === 0 ? "You have not placed an order yet." : `You have placed ${total} ${total === 1 ? "order" : "orders"}.`}
        </p>
      </section>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { href: "/account/orders", label: "My orders", icon: Package },
          { href: "/account/addresses", label: "Saved addresses", icon: MapPin },
          { href: "/account/profile", label: "Profile & password", icon: UserRound },
        ].map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="flex items-center gap-3 rounded-2xl border bg-card p-4 font-medium transition-colors hover:border-primary">
            <Icon className="size-5 text-primary" /> {label}
          </Link>
        ))}
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">Recent orders</h2>
          <Link href="/account/orders" className="text-sm font-medium text-primary hover:underline">View all</Link>
        </div>
        {orders.isPending ? (
          <Skeleton className="h-20 w-full rounded-2xl" />
        ) : orders.data && orders.data.items.length > 0 ? (
          <ul className="space-y-3">{orders.data.items.map((o) => <OrderRow key={o.id} order={o} />)}</ul>
        ) : (
          <p className="text-sm text-muted-foreground">Nothing here yet.</p>
        )}
      </section>
    </div>
  );
}
