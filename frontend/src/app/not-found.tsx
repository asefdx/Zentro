import { EmptyState } from "@/components/common/empty-state";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-20">
      <EmptyState
        title="Page not found"
        description="The page you are looking for does not exist or has been moved."
        actionLabel="Back to home"
        actionHref="/"
      />
    </div>
  );
}
