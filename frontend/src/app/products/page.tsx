import { Suspense } from "react";
import { ProductGridSkeleton } from "@/components/common/loading-skeleton";
import { ProductListing } from "@/components/product/product-listing";

export const metadata = { title: "All products" };

export default function ProductsPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <Suspense fallback={<ProductGridSkeleton />}>
        <ProductListing />
      </Suspense>
    </div>
  );
}
