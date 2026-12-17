import Link from "next/link";
import { Logo } from "./logo";
import { categories } from "@/lib/mock-data";

export function Footer() {
  return (
    <footer className="mt-16 border-t bg-muted">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-3">
          <Logo />
          <p className="text-sm text-muted-foreground">
            Quality products at fair prices, delivered across Bangladesh.
          </p>
        </div>
        <div>
          <h3 className="mb-3 text-sm font-semibold">Shop</h3>
          <ul className="space-y-2 text-sm text-muted-foreground">
            {categories.slice(0, 5).map((c) => (
              <li key={c.id}>
                <Link href={`/products?category=${c.slug}`} className="hover:text-primary">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-3 text-sm font-semibold">Account</h3>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li><Link href="/login" className="hover:text-primary">Login</Link></li>
            <li><Link href="/cart" className="hover:text-primary">Cart</Link></li>
            <li><Link href="/products" className="hover:text-primary">All products</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="mb-3 text-sm font-semibold">Payment & delivery</h3>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li>Cash on Delivery</li>
            <li>Nationwide delivery</li>
            <li>Prices in BDT (৳)</li>
          </ul>
        </div>
      </div>
      <div className="border-t py-4 text-center text-xs text-muted-foreground">
        © ZENTRO. All rights reserved. Photos provided by{" "}
        <a href="https://www.pexels.com" target="_blank" rel="noopener noreferrer" className="underline hover:text-primary">Pexels</a>.
      </div>
    </footer>
  );
}
