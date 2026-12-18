"use client";

import { ErrorState } from "@/components/common/error-state";

/** Shown when a page fails to load (for example the server cannot be reached). */
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-20">
      <ErrorState
        title="This page could not be loaded"
        description="The server may be unavailable. Please try again in a moment."
        onRetry={reset}
      />
    </div>
  );
}
