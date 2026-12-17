import { Suspense } from "react";
import { OrderView } from "@/components/checkout/order-view";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata = { title: "Order" };

async function Order({ params }: { params: PageProps<"/orders/[id]">["params"] }) {
  const { id } = await params;
  return <OrderView id={id} />;
}

export default function OrderPage(props: PageProps<"/orders/[id]">) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <Suspense fallback={<Skeleton className="mx-auto h-96 w-full max-w-3xl rounded-2xl" />}>
        <Order params={props.params} />
      </Suspense>
    </div>
  );
}
