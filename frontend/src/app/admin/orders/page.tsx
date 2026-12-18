import { Suspense } from "react";
import { OrdersView } from "@/components/admin/orders-view";
import { TableSkeleton } from "@/components/admin/admin-common";

export const metadata = { title: "Orders" };

// useSearchParams (status filter in the URL) needs a Suspense boundary.
export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <OrdersView />
    </Suspense>
  );
}
