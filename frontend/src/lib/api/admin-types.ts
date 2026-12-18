import type { Order, OrderStatus } from "./types";

/** Money values are strings with 2 decimals ("1150.50"), exactly as the API sends them. */

export interface OrderCustomer {
  id: string;
  name: string;
  email: string;
  phone: string | null;
}

export interface AdminOrderSummary {
  id: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  paymentStatus: "UNPAID" | "PAID";
  total: string;
  itemCount: number;
  createdAt: string;
  recipientName: string | null;
  customer: OrderCustomer;
}

export interface AdminOrderDetail extends Order {
  customer: OrderCustomer;
  /** The only statuses this order may move to (the server checks again). */
  nextStatuses: OrderStatus[];
}

export interface AdminCustomerSummary {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  createdAt: string;
  orderCount: number;
  totalSpent: string;
}

export interface AdminCustomerDetail extends AdminCustomerSummary {
  recentOrders: {
    id: string;
    orderNumber: string;
    orderStatus: OrderStatus;
    total: string;
    itemCount: number;
    createdAt: string;
  }[];
}

export interface AdminStats {
  orders: { total: number; byStatus: Record<OrderStatus, number> };
  customers: number;
  products: { active: number; inactive: number };
  revenue: { total: string; today: string; last7Days: string; last30Days: string };
  lowStockThreshold: number;
  lowStock: { id: string; name: string; slug: string; stock: number }[];
  recentOrders: {
    id: string;
    orderNumber: string;
    orderStatus: OrderStatus;
    total: string;
    createdAt: string;
    customerName: string;
  }[];
}

export interface AdminProductImage {
  id: string;
  url: string;
  productId: string;
  sortOrder: number;
}

export interface AdminProduct {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: string;
  compareAtPrice: string | null;
  stock: number;
  categoryId: string;
  isActive: boolean;
  createdAt: string;
  category: { id: string; name: string; slug: string };
  images: AdminProductImage[];
}

export interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  /** All products of the category, active and inactive. */
  _count: { products: number };
}

export interface ProductPayload {
  name: string;
  description: string;
  price: number;
  /** `null` removes the old (struck-through) price. */
  compareAtPrice: number | null;
  stock: number;
  categoryId: string;
  isActive: boolean;
}
