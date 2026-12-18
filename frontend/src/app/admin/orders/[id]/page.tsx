import { Suspense } from "react";
import { OrderDetailView } from "@/components/admin/order-detail-view";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata = { title: "Order" };

async function Detail({ params }: { params: PageProps<"/admin/orders/[id]">["params"] }) {
  const { id } = await params;
  return <OrderDetailView id={id} />;
}

export default function AdminOrderPage(props: PageProps<"/admin/orders/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
      <Detail params={props.params} />
    </Suspense>
  );
}
