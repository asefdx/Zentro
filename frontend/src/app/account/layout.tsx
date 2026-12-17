import { AccountShell } from "@/components/account/account-shell";

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="mb-6 text-2xl font-bold">My account</h1>
      <AccountShell>{children}</AccountShell>
    </div>
  );
}
