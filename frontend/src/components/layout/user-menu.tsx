"use client";

import Link from "next/link";
import { LogOut, User } from "lucide-react";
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
