import { Suspense } from "react";
import { CustomerDetailView } from "@/components/admin/customers-view";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata = { title: "Customer" };

async function Detail({ params }: { params: PageProps<"/admin/customers/[id]">["params"] }) {
  const { id } = await params;
  return <CustomerDetailView id={id} />;
}

export default function AdminCustomerPage(props: PageProps<"/admin/customers/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-80 w-full rounded-2xl" />}>
      <Detail params={props.params} />
    </Suspense>
  );
}
