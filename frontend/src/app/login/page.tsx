import { EmptyState } from "@/components/common/empty-state";

export const metadata = { title: "Login" };

// Placeholder: login and registration are built in Phase 4/11.
export default function LoginPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16">
      <EmptyState
        title="Login is coming soon"
        description="Customer accounts will be available in an upcoming release."
        actionLabel="Back to home"
        actionHref="/"
      />
    </div>
  );
}
