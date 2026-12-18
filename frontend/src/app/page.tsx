import Link from "next/link";
import { ArrowRight, Banknote, Headphones, ShieldCheck, Truck } from "lucide-react";
import { CategoryGrid } from "@/components/home/category-grid";
import { ProductSection } from "@/components/home/product-section";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const perks = [
  { icon: Truck, title: "Nationwide delivery", text: "To every district in Bangladesh" },
  { icon: Banknote, title: "Cash on Delivery", text: "Pay when your order arrives" },
  { icon: ShieldCheck, title: "Genuine products", text: "Quality you can trust" },
  { icon: Headphones, title: "Friendly support", text: "We are here to help" },
];

export default function HomePage() {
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

      <CategoryGrid />

      <ProductSection id="deals" title="Hot deals" filters={{ onSale: true, limit: 8 }} viewAllHref="/products?onSale=true" />

      <ProductSection id="new-arrivals" title="New arrivals" filters={{ limit: 8 }} viewAllHref="/products" />
    </div>
  );
}
