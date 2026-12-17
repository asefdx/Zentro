import { cn } from "@/lib/utils";
import type { OrderStatus } from "@/lib/api/types";

const STYLES: Record<OrderStatus, { label: string; className: string }> = {
  PENDING: { label: "Pending", className: "bg-amber-100 text-amber-800" },
  CONFIRMED: { label: "Confirmed", className: "bg-blue-100 text-blue-800" },
  PROCESSING: { label: "Processing", className: "bg-blue-100 text-blue-800" },
  SHIPPED: { label: "Shipped", className: "bg-indigo-100 text-indigo-800" },
  DELIVERED: { label: "Delivered", className: "bg-green-100 text-green-800" },
  CANCELLED: { label: "Cancelled", className: "bg-neutral-200 text-neutral-700" },
};

export function statusLabel(status: OrderStatus): string {
  return STYLES[status].label;
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const s = STYLES[status];
  return <span className={cn("inline-block rounded-full px-2.5 py-0.5 text-xs font-medium", s.className)}>{s.label}</span>;
}
