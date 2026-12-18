"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiList } from "./client";
import type {
  AdminCategory,
  AdminCustomerDetail,
  AdminCustomerSummary,
  AdminOrderDetail,
  AdminOrderSummary,
  AdminProduct,
  AdminProductImage,
  AdminStats,
  ProductPayload,
} from "./admin-types";
import type { OrderStatus } from "./types";

/** Builds "?a=1&b=2" and skips empty values. */
function qs(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

// These hooks are only used inside the admin shell, which renders its pages for ADMIN users only.
// The server still checks the role on every request: the shell is a courtesy, not the security.

// ---- dashboard ----------------------------------------------------------------

export function useAdminStats() {
  return useQuery({
    queryKey: ["admin", "stats"],
    queryFn: () => api<AdminStats>("/admin/stats"),
    staleTime: 0,
  });
}

// ---- orders -------------------------------------------------------------------

export function useAdminOrders(params: { page: number; status?: OrderStatus; q?: string }) {
  return useQuery({
    queryKey: ["admin", "orders", params],
    queryFn: () => apiList<AdminOrderSummary>(`/admin/orders${qs({ ...params, limit: 15 })}`),
    placeholderData: (previous) => previous,
    staleTime: 0,
  });
}

export function useAdminOrder(id: string) {
  return useQuery({
    queryKey: ["admin", "order", id],
    queryFn: () => api<AdminOrderDetail>(`/admin/orders/${id}`),
    staleTime: 0,
  });
}

export function useChangeOrderStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; status: OrderStatus }) =>
      api<AdminOrderDetail>(`/admin/orders/${v.id}/status`, { method: "PATCH", json: { status: v.status } }),
    onSuccess: (order) => {
      qc.setQueryData(["admin", "order", order.id], order);
      qc.invalidateQueries({ queryKey: ["admin", "orders"] });
      qc.invalidateQueries({ queryKey: ["admin", "stats"] });
      qc.invalidateQueries({ queryKey: ["admin", "customer"] });
      qc.invalidateQueries({ queryKey: ["admin", "products"] }); // a cancel puts stock back
    },
    // Someone else may have changed the order at the same moment: show what it really is now.
    onError: (_e, v) => qc.invalidateQueries({ queryKey: ["admin", "order", v.id] }),
  });
}

// ---- customers ----------------------------------------------------------------

export function useAdminCustomers(params: { page: number; q?: string }) {
  return useQuery({
    queryKey: ["admin", "customers", params],
    queryFn: () => apiList<AdminCustomerSummary>(`/admin/customers${qs({ ...params, limit: 15 })}`),
    placeholderData: (previous) => previous,
    staleTime: 0,
  });
}

export function useAdminCustomer(id: string) {
  return useQuery({
    queryKey: ["admin", "customer", id],
    queryFn: () => api<AdminCustomerDetail>(`/admin/customers/${id}`),
    staleTime: 0,
  });
}

// ---- products -----------------------------------------------------------------

export function useAdminProducts(params: { page: number; q?: string; isActive?: boolean }) {
  return useQuery({
    queryKey: ["admin", "products", params],
    queryFn: () => apiList<AdminProduct>(`/admin/products${qs({ ...params, limit: 15, sort: "newest" })}`),
    placeholderData: (previous) => previous,
    staleTime: 0,
  });
}

export function useAdminProduct(id: string) {
  return useQuery({
    queryKey: ["admin", "product", id],
    queryFn: () => api<AdminProduct>(`/admin/products/${id}`),
    staleTime: 0,
  });
}

function useProductMutation<V>(fn: (v: V) => Promise<AdminProduct>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (product) => {
      qc.setQueryData(["admin", "product", product.id], product);
      qc.invalidateQueries({ queryKey: ["admin", "products"] });
      qc.invalidateQueries({ queryKey: ["admin", "stats"] });
      qc.invalidateQueries({ queryKey: ["admin", "categories"] });
    },
  });
}

export function useCreateProduct() {
  // On create the old price is simply left out when empty (`null` is only meaningful on update).
  return useProductMutation((v: ProductPayload) =>
    api<AdminProduct>("/admin/products", { method: "POST", json: { ...v, compareAtPrice: v.compareAtPrice ?? undefined } }),
  );
}

export function useUpdateProduct() {
  return useProductMutation((v: { id: string; changes: Partial<ProductPayload> }) =>
    api<AdminProduct>(`/admin/products/${v.id}`, { method: "PATCH", json: v.changes }),
  );
}

export function useDeleteProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<{ id: string; deleted: boolean; deactivated: boolean }>(`/admin/products/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin"] });
    },
  });
}

// ---- product images ---------------------------------------------------------------

function useImageMutation<V>(fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (_d, v) => {
      const productId = (v as { productId: string }).productId;
      qc.invalidateQueries({ queryKey: ["admin", "product", productId] });
      qc.invalidateQueries({ queryKey: ["admin", "products"] });
    },
  });
}

export function useUploadImage() {
  return useImageMutation((v: { productId: string; file: File }) => {
    const form = new FormData();
    form.append("file", v.file);
    return api<AdminProductImage>(`/admin/products/${v.productId}/images`, { method: "POST", body: form });
  });
}

export function useReorderImages() {
  return useImageMutation((v: { productId: string; imageIds: string[] }) =>
    api<AdminProductImage[]>(`/admin/products/${v.productId}/images/order`, { method: "PATCH", json: { imageIds: v.imageIds } }),
  );
}

export function useDeleteImage() {
  return useImageMutation((v: { productId: string; imageId: string }) =>
    api<null>(`/admin/products/${v.productId}/images/${v.imageId}`, { method: "DELETE" }),
  );
}

// ---- categories -------------------------------------------------------------------

export function useAdminCategories() {
  return useQuery({
    queryKey: ["admin", "categories"],
    queryFn: () => api<AdminCategory[]>("/admin/categories"),
    staleTime: 0,
  });
}

function useCategoryMutation<V>(fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "categories"] }),
  });
}

export function useCreateCategory() {
  return useCategoryMutation((v: { name: string; description?: string }) =>
    api<AdminCategory>("/admin/categories", { method: "POST", json: v }),
  );
}

export function useUpdateCategory() {
  return useCategoryMutation((v: { id: string; name: string; description: string }) =>
    api<AdminCategory>(`/admin/categories/${v.id}`, { method: "PATCH", json: { name: v.name, description: v.description } }),
  );
}

export function useDeleteCategory() {
  return useCategoryMutation((id: string) => api<null>(`/admin/categories/${id}`, { method: "DELETE" }));
}
