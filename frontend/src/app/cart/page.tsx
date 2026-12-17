import { CartView } from "@/components/cart/cart-view";

export const metadata = { title: "Cart" };

export default function CartPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="mb-6 text-2xl font-bold">Shopping cart</h1>
      <CartView />
    </div>
  );
}
