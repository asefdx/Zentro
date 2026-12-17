"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "./client";
import type { Cart, Order, Quote, ShippingAddress, User } from "./types";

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
