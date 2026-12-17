import { OrderList } from "@/components/account/order-list";

export const metadata = { title: "My orders" };

export default function AccountOrdersPage() {
  return (
    <section>
      <h2 className="mb-4 text-lg font-bold">My orders</h2>
      <OrderList />
    </section>
  );
}
