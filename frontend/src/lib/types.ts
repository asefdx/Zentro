/** Shapes returned by the public catalogue API (`GET /api/categories`, `GET /api/products`). */

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  /** Number of ACTIVE products in the category. */
  _count?: { products: number };
}

export interface ProductImageData {
  id: string;
  url: string;
  sortOrder: number;
}

/** Money values are strings with 2 decimals, e.g. "1150.00". They are only converted for display. */
export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: string;
  compareAtPrice: string | null;
  stock: number;
  category: { id: string; name: string; slug: string };
  /** Sorted by `sortOrder`; the first one is the main image. May be empty. */
  images: ProductImageData[];
}

/** Shown when a product has no uploaded photo. */
export const PLACEHOLDER_IMAGE = "/placeholder-product.svg";

export function productImageUrls(product: Pick<Product, "images">): string[] {
  const urls = product.images.map((i) => i.url);
  return urls.length ? urls : [PLACEHOLDER_IMAGE];
}
