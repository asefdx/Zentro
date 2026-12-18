"use client";

import Link from "next/link";
import { LogOut, ShieldCheck, User } from "lucide-react";
import { toast } from "sonner";
import { useLogout, useMe } from "@/lib/api/hooks";

export function UserMenu() {
  const { data: me, isPending } = useMe();
  const logout = useLogout();

  if (isPending) return <div className="hidden h-9 w-20 sm:block" aria-hidden />;

  if (!me) {
    return (
      <Link
        href="/login"
        className="hidden items-center gap-2 rounded-full px-3 py-2 text-sm font-medium hover:bg-accent sm:flex"
      >
        <User className="size-4" /> Login
      </Link>
    );
  }

  return (
    <div className="hidden items-center gap-1 sm:flex">
      {me.role === "ADMIN" && (
        <Link href="/admin" className="flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-2 text-sm font-medium text-primary hover:bg-primary/20">
          <ShieldCheck className="size-4" /> Admin
        </Link>
      )}
      <Link href="/account" className="flex max-w-40 items-center gap-2 truncate rounded-full px-3 py-2 text-sm font-medium hover:bg-accent" title={me.email}>
        <User className="size-4 shrink-0" /> <span className="truncate">{me.name}</span>
      </Link>
      <button
        type="button"
        onClick={() =>
          logout.mutate(undefined, {
            onSuccess: () => toast.success("You are signed out"),
            onError: (e) => toast.error(e.message),
          })
        }
        disabled={logout.isPending}
        className="flex items-center gap-1 rounded-full px-3 py-2 text-sm hover:bg-accent"
      >
        <LogOut className="size-4" /> Logout
      </button>
    </div>
  );
}

/** Admin entry for the mobile menu. Renders nothing unless the signed-in user is an ADMIN. */
export function AdminMobileLink() {
  const { data: me } = useMe();
  if (me?.role !== "ADMIN") return null;
  return (
    <Link href="/admin" className="rounded-lg px-3 py-2 font-medium text-primary hover:bg-accent">
      Admin dashboard
    </Link>
  );
}
