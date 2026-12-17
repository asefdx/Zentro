import Link from "next/link";
import { ArrowRight, Banknote, Headphones, ShieldCheck, Truck } from "lucide-react";
import { ProductGrid } from "@/components/product/product-grid";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { categories, products } from "@/lib/mock-data";

const perks = [
  { icon: Truck, title: "Nationwide delivery", text: "To every district in Bangladesh" },
  { icon: Banknote, title: "Cash on Delivery", text: "Pay when your order arrives" },
  { icon: ShieldCheck, title: "Genuine products", text: "Quality you can trust" },
  { icon: Headphones, title: "Friendly support", text: "We are here to help" },
];

export default function HomePage() {
  const deals = products.filter((p) => p.compareAtPrice).slice(0, 8);
  const popular = [...products].sort((a, b) => b.reviewCount - a.reviewCount).slice(0, 8);

  return (
    <div className="mx-auto max-w-7xl space-y-12 px-4 py-6">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-orange-400 px-6 py-12 text-primary-foreground sm:px-12 sm:py-16">
        <div className="relative z-10 max-w-xl space-y-4">
          <p className="text-sm font-semibold uppercase tracking-widest opacity-90">New season sale</p>
          <h1 className="text-3xl font-extrabold leading-tight sm:text-5xl">
            Everything you need, delivered to your door
          </h1>
          <p className="text-base opacity-90 sm:text-lg">
            Shop electronics, fashion, home and more. Up to 30% off on selected items.
          </p>
          <Link
            href="/products"
            className={cn(buttonVariants({ size: "lg" }), "bg-white text-primary hover:bg-white/90")}
          >
            Shop now <ArrowRight className="size-4" />
          </Link>
        </div>
        <div className="absolute -right-16 -top-16 size-72 rounded-full bg-white/10" aria-hidden />
        <div className="absolute -bottom-24 right-24 size-64 rounded-full bg-white/10" aria-hidden />
      </section>

      <section aria-label="Why shop with us" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {perks.map(({ icon: Icon, title, text }) => (
          <div key={title} className="flex items-center gap-3 rounded-2xl border bg-card p-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
              <Icon className="size-5" />
            </span>
            <div>
              <p className="text-sm font-semibold">{title}</p>
              <p className="text-xs text-muted-foreground">{text}</p>
            </div>
          </div>
        ))}
      </section>

      <section aria-labelledby="shop-by-category">
        <h2 id="shop-by-category" className="mb-4 text-xl font-bold">Shop by category</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {categories.map((c) => (
            <Link
              key={c.id}
              href={`/products?category=${c.slug}`}
              className="rounded-2xl border bg-card p-4 text-center text-sm font-medium transition-colors hover:border-primary hover:bg-accent hover:text-accent-foreground"
            >
              {c.name}
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="deals">
        <div className="mb-4 flex items-end justify-between">
          <h2 id="deals" className="text-xl font-bold">Hot deals</h2>
          <Link href="/products" className="text-sm font-medium text-primary hover:underline">View all</Link>
        </div>
        <ProductGrid products={deals} />
      </section>

      <section aria-labelledby="popular">
        <h2 id="popular" className="mb-4 text-xl font-bold">Popular right now</h2>
        <ProductGrid products={popular} />
      </section>
    </div>
  );
}
