"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, MapPin, Package, UserRound } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/lib/api/hooks";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/account", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/account/orders", label: "My orders", icon: Package },
  { href: "/account/addresses", label: "Addresses", icon: MapPin },
  { href: "/account/profile", label: "Profile", icon: UserRound },
] as const;

export function AccountShell({ children }: { children: React.ReactNode }) {
  const me = useMe();
  const pathname = usePathname();

  if (me.isPending) return <Skeleton className="h-96 w-full rounded-2xl" />;
  if (!me.data) {
    return (
      <EmptyState
        title="Sign in to see your account"
        description="Your orders, addresses and profile are here once you sign in."
        actionLabel="Sign in"
        actionHref={`/login?next=${encodeURIComponent(pathname)}`}
      />
    );
  }

  return (
    <div className="grid gap-6 md:grid-cols-[220px_1fr]">
      <nav aria-label="Account" className="flex gap-1 overflow-x-auto md:flex-col">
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
