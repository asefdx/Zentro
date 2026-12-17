import { EmptyState } from "@/components/common/empty-state";

export const metadata = { title: "Cart" };

// Placeholder: the real cart is built in Phase 7.
export default function CartPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16">
      <EmptyState
        title="Your cart is empty"
        description="The shopping cart will be available soon. Keep browsing for now."
        actionLabel="Continue shopping"
        actionHref="/products"
      />
    </div>
  );
}
