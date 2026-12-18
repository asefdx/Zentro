import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { ProductGallery } from "@/components/product/product-gallery";
import { PriceDisplay } from "@/components/product/price-display";
import { RelatedProducts } from "@/components/product/related-products";
import { Badge } from "@/components/ui/badge";
import { AddToCart } from "@/components/cart/add-to-cart";
import { fetchProductBySlug } from "@/lib/api/server";
import { productImageUrls } from "@/lib/types";

export async function generateMetadata({ params }: PageProps<"/products/[slug]">) {
  const { slug } = await params;
  const product = await fetchProductBySlug(slug);
  return { title: product?.name ?? "Product not found" };
}

export default async function ProductDetailPage({ params }: PageProps<"/products/[slug]">) {
  const { slug } = await params;
  const product = await fetchProductBySlug(slug);
  if (!product) notFound();

  const inStock = product.stock > 0;

  return (
    <div className="mx-auto max-w-7xl space-y-12 px-4 py-6">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        <Link href="/" className="hover:text-primary">Home</Link>
        <ChevronRight className="size-3" />
        <Link href={`/products?category=${product.category.slug}`} className="hover:text-primary">
          {product.category.name}
        </Link>
        <ChevronRight className="size-3" />
        <span className="text-foreground">{product.name}</span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-2">
        <ProductGallery images={productImageUrls(product)} name={product.name} />
        <div className="space-y-5">
          <h1 className="text-2xl font-bold sm:text-3xl">{product.name}</h1>
          <PriceDisplay price={product.price} compareAtPrice={product.compareAtPrice} size="lg" />
          <div>
            {inStock ? (
              <Badge variant="secondary" className="bg-emerald-100 text-emerald-700">
                In stock{product.stock <= 10 ? ` — only ${product.stock} left` : ""}
              </Badge>
            ) : (
              <Badge variant="destructive">Out of stock</Badge>
            )}
          </div>
          <p className="whitespace-pre-line leading-relaxed text-muted-foreground">{product.description}</p>
          <div className="space-y-2 border-t pt-5">
            <AddToCart productId={product.id} slug={product.slug} stock={product.stock} />
            <p className="text-xs text-muted-foreground">Cash on Delivery available.</p>
          </div>
        </div>
      </div>

      <RelatedProducts categorySlug={product.category.slug} excludeId={product.id} />
    </div>
  );
}
