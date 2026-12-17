import type { DIVISIONS } from "@/lib/address-schema";

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: "CUSTOMER" | "ADMIN";
  createdAt: string;
}

/** Money values from the API are strings with 2 decimals, e.g. "1150.50". */
export interface CartLine {
  id: string;
  productId: string;
  quantity: number;
  available: boolean;
  issue: string | null;
  product: {
    id: string;
    name: string;
    slug: string;
    stock: number;
    image: string | null;
    compareAtPrice: string | null;
  };
  unitPrice: string;
  lineTotal: string;
}

export interface Cart {
  items: CartLine[];
  totalItems: number;
  subtotal: string;
  hasIssues: boolean;
}


export interface ShippingAddress {
  recipientName: string;
  phone: string;
  division: (typeof DIVISIONS)[number];
  district: string;
  area: string;
  streetAddress: string;
}

export type OrderStatus = "PENDING" | "CONFIRMED" | "PROCESSING" | "SHIPPED" | "DELIVERED" | "CANCELLED";

export interface Order {
  id: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  paymentMethod: "COD";
  paymentStatus: "UNPAID" | "PAID" | "REFUNDED";
  subtotal: string;
  shippingFee: string;
  total: string;
  shippingAddress: ShippingAddress;
  createdAt: string;
  items: {
    id: string;
    productId: string | null;
    productName: string;
    productPrice: string;
    quantity: number;
    subtotal: string;
  }[];
}

export interface Quote {
  itemCount: number;
  subtotal: string;
  shippingFee: string;
  total: string;
  hasIssues: boolean;
}

export interface Address extends ShippingAddress {
  id: string;
}
