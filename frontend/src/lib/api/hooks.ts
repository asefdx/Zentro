"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, apiList } from "./client";
import type { Address, Cart, Order, Quote, ShippingAddress, User } from "./types";

// ---- auth -----------------------------------------------------------------

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    // 401 just means "not signed in": that is a normal answer, not an error.
    queryFn: async () => {
      try {
        return await api<User>("/auth/me");
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 60_000,
    retry: false,
  });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { email: string; password: string }) => api<User>("/auth/login", { method: "POST", json: v }),
    onSuccess: (user) => {
      qc.setQueryData(["me"], user);
      qc.invalidateQueries({ queryKey: ["cart"] });
    },
  });
}

export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { name: string; email: string; password: string; phone?: string }) =>
      api<User>("/auth/register", { method: "POST", json: v }),
    onSuccess: (user) => {
      qc.setQueryData(["me"], user);
      qc.invalidateQueries({ queryKey: ["cart"] });
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ message: string }>("/auth/logout", { method: "POST" }),
    onSuccess: () => {
      qc.setQueryData(["me"], null);
      qc.removeQueries({ queryKey: ["cart"] });
    },
  });
}

// ---- cart -----------------------------------------------------------------

export function useCart() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["cart"],
    queryFn: () => api<Cart>("/cart"),
    enabled: !!me,
  });
}

function useCartMutation<V>(fn: (v: V) => Promise<Cart>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    // Every cart endpoint returns the whole updated cart, so we can store it directly.
    onSuccess: (cart) => qc.setQueryData(["cart"], cart),
  });
}

/**
 * TEMPORARY BRIDGE (until Phase 11): the product pages still use mock data, whose ids are not real.
 * Mock and database slugs are generated the same way, so the real product is looked up by slug.
 */
export function useAddToCart() {
  return useCartMutation(async (v: { slug: string; quantity: number }) => {
    const product = await api<{ id: string }>(`/products/slug/${encodeURIComponent(v.slug)}`);
    return api<Cart>("/cart", { method: "POST", json: { productId: product.id, quantity: v.quantity } });
  });
}

export function useUpdateCartItem() {
  return useCartMutation((v: { id: string; quantity: number }) =>
    api<Cart>(`/cart/${v.id}`, { method: "PATCH", json: { quantity: v.quantity } }),
  );
}

export function useRemoveCartItem() {
  return useCartMutation((id: string) => api<Cart>(`/cart/${id}`, { method: "DELETE" }));
}

// ---- checkout & orders ------------------------------------------------------

export function useQuote(district: string) {
  const { data: me } = useMe();
  const d = district.trim();
  return useQuery({
    queryKey: ["quote", d.toLowerCase()],
    queryFn: () => api<Quote>(`/orders/quote?district=${encodeURIComponent(d)}`),
    enabled: !!me && d.length >= 2,
    placeholderData: (previous) => previous,
  });
}

export function usePlaceOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { shippingAddress: ShippingAddress; idempotencyKey: string }) =>
      api<Order>("/orders", { method: "POST", json: { ...v, paymentMethod: "COD" } }),
    onSuccess: (order) => {
      qc.setQueryData(["order", order.id], order);
      qc.invalidateQueries({ queryKey: ["cart"] });
      qc.invalidateQueries({ queryKey: ["quote"] });
    },
    // A failed checkout (e.g. stock changed) must show the cart as it really is now.
    onError: () => qc.invalidateQueries({ queryKey: ["cart"] }),
  });
}

export function useOrder(id: string) {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["order", id],
    queryFn: () => api<Order>(`/orders/${id}`),
    enabled: !!me,
  });
}

// ---- my orders ----------------------------------------------------------------

export function useOrders(page: number, limit = 10) {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["orders", page, limit],
    queryFn: () => apiList<Order>(`/orders/my-orders?page=${page}&limit=${limit}`),
    enabled: !!me,
    placeholderData: (previous) => previous,
  });
}

export function useCancelOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<Order>(`/orders/${id}/cancel`, { method: "POST" }),
    onSuccess: (order) => {
      qc.setQueryData(["order", order.id], order);
      qc.invalidateQueries({ queryKey: ["orders"] });
    },
    // The shop may have confirmed the order a moment ago: show its real status.
    onError: (_e, id) => {
      qc.invalidateQueries({ queryKey: ["order", id] });
      qc.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}

// ---- profile -------------------------------------------------------------------

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { name: string; phone: string | null }) => api<User>("/users/me", { method: "PATCH", json: v }),
    onSuccess: (user) => qc.setQueryData(["me"], user),
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (v: { currentPassword: string; newPassword: string }) =>
      api<{ message: string }>("/users/me/password", { method: "PATCH", json: v }),
  });
}

// ---- address book ----------------------------------------------------------------

export function useAddresses() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["addresses"],
    queryFn: () => api<Address[]>("/addresses"),
    enabled: !!me,
  });
}

function useAddressMutation<V>(fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["addresses"] }),
  });
}

export function useCreateAddress() {
  return useAddressMutation((v: ShippingAddress) => api<Address>("/addresses", { method: "POST", json: v }));
}

export function useUpdateAddress() {
  return useAddressMutation((v: { id: string; address: ShippingAddress }) =>
    api<Address>(`/addresses/${v.id}`, { method: "PATCH", json: v.address }),
  );
}

export function useDeleteAddress() {
  return useAddressMutation((id: string) => api<null>(`/addresses/${id}`, { method: "DELETE" }));
}
