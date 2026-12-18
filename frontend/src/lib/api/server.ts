import { cache } from "react";
import type { Product } from "@/lib/types";
import { API_URL } from "./client";

/**
 * Loads one product on the server (for the product page: real 404 status and a page title).
 * `cache()` makes the title and the page share one request. Returns null for a missing/inactive
 * product; any other failure throws, so the error page is shown instead of a false "not found".
 */
export const fetchProductBySlug = cache(async (slug: string): Promise<Product | null> => {
  const res = await fetch(`${API_URL}/products/slug/${encodeURIComponent(slug)}`, { cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Product request failed (${res.status})`);
  const body = (await res.json()) as { data: Product };
  return body.data;
});
