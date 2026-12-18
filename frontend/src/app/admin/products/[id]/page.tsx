import { Suspense } from "react";
import { EditProductView } from "@/components/admin/product-form";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata = { title: "Edit product" };

async function Edit({ params }: { params: PageProps<"/admin/products/[id]">["params"] }) {
  const { id } = await params;
  return <EditProductView id={id} />;
}

export default function AdminEditProductPage(props: PageProps<"/admin/products/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
      <Edit params={props.params} />
    </Suspense>
  );
}
