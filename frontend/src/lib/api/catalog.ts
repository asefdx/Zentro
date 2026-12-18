"use client";

import { useQuery } from "@tanstack/react-query";
import type { Category, Product } from "@/lib/types";
import { api, apiList } from "./client";

export const PRODUCT_SORTS = [
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "name", label: "Name: A to Z" },
] as const;

export interface ProductFilterParams {
  q?: string;
  category?: string;
  minPrice?: string;
  maxPrice?: string;
  sort?: string;
  page?: number;
  limit?: number;
  onSale?: boolean;
}

/** Builds the query string, leaving out empty values so the backend only sees real filters. */
export function productQueryString(f: ProductFilterParams): string {
  const params = new URLSearchParams();
  if (f.q) params.set("q", f.q);
  if (f.category) params.set("category", f.category);
  if (f.minPrice) params.set("minPrice", f.minPrice);
  if (f.maxPrice) params.set("maxPrice", f.maxPrice);
  if (f.sort && f.sort !== "newest") params.set("sort", f.sort);
  if (f.page && f.page > 1) params.set("page", String(f.page));
  if (f.limit) params.set("limit", String(f.limit));
  if (f.onSale) params.set("onSale", "true");
  return params.toString();
}

export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: () => api<Category[]>("/categories"),
    staleTime: 5 * 60_000,
  });
}

export function useProducts(filters: ProductFilterParams) {
  const qs = productQueryString(filters);
  return useQuery({
    queryKey: ["products", qs],
    queryFn: () => apiList<Product>(`/products${qs ? `?${qs}` : ""}`),
    staleTime: 30_000,
    // Keep showing the previous page while the next one loads (no flicker on filter changes).
    placeholderData: (previous) => previous,
  });
}
