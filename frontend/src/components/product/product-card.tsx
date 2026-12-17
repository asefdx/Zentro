import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { discountPercent } from "@/lib/format";
import type { Product } from "@/lib/types";
import { PriceDisplay } from "./price-display";
import { ProductImage } from "./product-image";
import { RatingStars } from "./rating-stars";

export function ProductCard({ product }: { product: Product }) {
  const discount = discountPercent(product.price, product.compareAtPrice);
  const outOfStock = product.stock === 0;
  return (
    <Link
      href={`/products/${product.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="relative aspect-square overflow-hidden bg-muted">
        <ProductImage src={product.images[0]} alt={product.name} />
        {discount > 0 && (
          <Badge className="absolute left-2 top-2 bg-primary text-primary-foreground">
            -{discount}%
          </Badge>
        )}
        {outOfStock && (
          <div className="absolute inset-0 grid place-items-center bg-background/70 text-sm font-semibold">
            Out of stock
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <h3 className="line-clamp-2 min-h-10 text-sm font-medium leading-5">{product.name}</h3>
        <RatingStars rating={product.rating} reviewCount={product.reviewCount} />
        <div className="mt-auto">
          <PriceDisplay price={product.price} compareAtPrice={product.compareAtPrice} />
        </div>
      </div>
    </Link>
  );
}
