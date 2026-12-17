import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, ShoppingCart } from "lucide-react";
import { ProductGallery } from "@/components/product/product-gallery";
import { ProductGrid } from "@/components/product/product-grid";
import { PriceDisplay } from "@/components/product/price-display";
import { RatingStars } from "@/components/product/rating-stars";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  getCategoryBySlug,
  getProductBySlug,
  getRelatedProducts,
  products,
} from "@/lib/mock-data";

export function generateStaticParams() {
  return products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/products/[slug]">) {
  const { slug } = await params;
  const product = getProductBySlug(slug);
  return { title: product?.name ?? "Product not found" };
}

export default async function ProductDetailPage({ params }: PageProps<"/products/[slug]">) {
  const { slug } = await params;
  const product = getProductBySlug(slug);
  if (!product) notFound();

  const category = getCategoryBySlug(product.categorySlug);
  const related = getRelatedProducts(product);
  const inStock = product.stock > 0;

  return (
    <div className="mx-auto max-w-7xl space-y-12 px-4 py-6">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        <Link href="/" className="hover:text-primary">Home</Link>
        <ChevronRight className="size-3" />
        {category && (
          <>
            <Link href={`/products?category=${category.slug}`} className="hover:text-primary">{category.name}</Link>
            <ChevronRight className="size-3" />
          </>
        )}
        <span className="text-foreground">{product.name}</span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-2">
        <div className="space-y-2">
          <ProductGallery images={product.images} name={product.name} />
          {product.imageCredits && product.imageCredits.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Photos by{" "}
              {product.imageCredits.map((c, i) => (
                <span key={c.sourceUrl}>
                  {i > 0 && ", "}
                  <a href={c.photographerUrl} target="_blank" rel="noopener noreferrer" className="underline hover:text-primary">
                    {c.photographer}
                  </a>
                </span>
              ))}{" "}
              on{" "}
              <a href="https://www.pexels.com" target="_blank" rel="noopener noreferrer" className="underline hover:text-primary">
                Pexels
              </a>
            </p>
          )}
        </div>
        <div className="space-y-5">
          <h1 className="text-2xl font-bold sm:text-3xl">{product.name}</h1>
          <RatingStars rating={product.rating} reviewCount={product.reviewCount} size={18} />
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
          <p className="leading-relaxed text-muted-foreground">{product.description}</p>
          <div className="space-y-2 border-t pt-5">
            <Button size="lg" disabled className="w-full sm:w-auto">
              <ShoppingCart className="size-4" /> Add to cart
            </Button>
            <p className="text-xs text-muted-foreground">
              Cart and checkout will be enabled in an upcoming release. Cash on Delivery supported.
            </p>
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section aria-labelledby="related">
          <h2 id="related" className="mb-4 text-xl font-bold">Related products</h2>
          <ProductGrid products={related} />
        </section>
      )}
    </div>
  );
}
