export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  compareAtPrice?: number;
  stock: number;
  categorySlug: string;
  images: string[];
  /** Photo attribution for each image (when the source asks for credit). */
  imageCredits?: ImageCredit[];
  rating: number;
  reviewCount: number;
}

export interface ImageCredit {
  photographer: string;
  photographerUrl: string;
  sourceUrl: string;
}
