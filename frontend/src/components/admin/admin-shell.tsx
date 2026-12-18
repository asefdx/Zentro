"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Package, ShieldAlert, ShoppingBag, Tags, Users } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/lib/api/hooks";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/orders", label: "Orders", icon: ShoppingBag },
  { href: "/admin/products", label: "Products", icon: Package },
  { href: "/admin/categories", label: "Categories", icon: Tags },
  { href: "/admin/customers", label: "Customers", icon: Users },
] as const;

/**
 * Gate + sidebar for everything under /admin.
 *
 * The role check here is only for a friendly screen: the real protection is the backend, which
 * answers 401/403 to every admin request that does not come from an ADMIN. Children are not
 * rendered (so no admin request is even sent) unless /auth/me says the user is an ADMIN.
 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const me = useMe();
  const pathname = usePathname();

  if (me.isPending) {
    return <Skeleton className="h-96 w-full rounded-2xl" />;
  }
  if (me.isError) {
    return <ErrorState description={me.error.message} onRetry={() => me.refetch()} />;
  }
  if (!me.data) {
    return (
      <EmptyState
        title="Sign in to open the admin area"
        description="Only shop administrators can use this area. Please sign in with an admin account."
        actionLabel="Sign in"
        actionHref={`/login?next=${encodeURIComponent(pathname)}`}
      />
    );
  }
  if (me.data.role !== "ADMIN") {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed py-16 text-center">
        <ShieldAlert className="size-10 text-muted-foreground" />
        <h2 className="text-lg font-semibold">You do not have access to this area</h2>
        <p className="max-w-sm text-sm text-muted-foreground">
          This area is only for shop administrators. You are signed in as {me.data.email}.
        </p>
        <Link href="/" className={buttonVariants({ variant: "outline" })}>Back to the shop</Link>
      </div>
    );
  }

  return (
    <div className="grid gap-6 md:grid-cols-[220px_1fr]">
      <nav aria-label="Admin" className="flex gap-1 overflow-x-auto md:flex-col">
        {LINKS.map(({ href, label, icon: Icon, ...rest }) => {
          const active = "exact" in rest ? pathname === href : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium hover:bg-accent",
                active && "bg-primary/10 text-primary hover:bg-primary/10",
              )}
            >
              <Icon className="size-4" /> {label}
            </Link>
          );
        })}
      </nav>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
