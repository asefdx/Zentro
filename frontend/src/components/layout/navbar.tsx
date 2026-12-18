import Link from "next/link";
import { Menu } from "lucide-react";
import { Logo } from "./logo";
import { SearchBar } from "./search-bar";
import { CategoryNavigation } from "./category-navigation";
import { CartButton } from "@/components/product/cart-button";
import { AdminMobileLink, UserMenu } from "./user-menu";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { categories } from "@/lib/mock-data";

export function Navbar() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 shadow-sm backdrop-blur">
      <div className="bg-foreground text-xs text-background">
        <p className="mx-auto max-w-7xl px-4 py-1.5 text-center">
          Cash on Delivery available all over Bangladesh
        </p>
      </div>
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
        <Sheet>
          <SheetTrigger
            render={<Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu" />}
          >
            <Menu className="size-5" />
          </SheetTrigger>
          <SheetContent side="left" className="w-72">
            <SheetHeader>
              <SheetTitle>Categories</SheetTitle>
            </SheetHeader>
            <ul className="flex flex-col gap-1 px-4">
              {categories.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/products?category=${c.slug}`}
                    className="block rounded-lg px-3 py-2 hover:bg-accent"
                  >
                    {c.name}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-col gap-1 border-t px-4 pt-4">
              <Link href="/login" className="rounded-lg px-3 py-2 hover:bg-accent">Login / Register</Link>
              <Link href="/account" className="rounded-lg px-3 py-2 hover:bg-accent">My account</Link>
              <Link href="/account/orders" className="rounded-lg px-3 py-2 hover:bg-accent">My orders</Link>
              <Link href="/cart" className="rounded-lg px-3 py-2 hover:bg-accent">My cart</Link>
              <AdminMobileLink />
            </div>
          </SheetContent>
        </Sheet>
        <Logo />
        <div className="mx-4 hidden max-w-2xl flex-1 md:block">
          <SearchBar />
        </div>
        <div className="ml-auto flex items-center gap-1">
          <UserMenu />
          <CartButton />
        </div>
      </div>
      <div className="px-4 pb-3 md:hidden">
        <SearchBar />
      </div>
      <div className="hidden md:block">
        <CategoryNavigation />
      </div>
    </header>
  );
}
