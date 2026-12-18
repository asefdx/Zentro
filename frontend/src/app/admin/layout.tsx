import { Suspense } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata = { title: { default: "Admin", template: "%s | Admin | ZENTRO" } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="mb-6 text-2xl font-bold">Shop admin</h1>
      {/* usePathname() in the shell needs Suspense on routes with a dynamic [id] segment. */}
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
        <AdminShell>{children}</AdminShell>
      </Suspense>
    </div>
  );
}
