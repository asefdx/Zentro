import { CheckoutView } from "@/components/checkout/checkout-view";

export const metadata = { title: "Checkout" };

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="mb-6 text-2xl font-bold">Checkout</h1>
      <CheckoutView />
    </div>
  );
}
