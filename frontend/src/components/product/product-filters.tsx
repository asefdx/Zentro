"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCategories } from "@/lib/api/catalog";

export interface FilterValues {
  category: string;
  minPrice: string;
  maxPrice: string;
}

export function ProductFilters({
  values,
  onChange,
}: {
  values: FilterValues;
  onChange: (next: FilterValues) => void;
}) {
  const [min, setMin] = useState(values.minPrice);
  const [max, setMax] = useState(values.maxPrice);
  const [error, setError] = useState("");
  const { data: categories = [] } = useCategories();

  function apply() {
    const lo = min === "" ? null : Number(min);
    const hi = max === "" ? null : Number(max);
    if ((lo !== null && (!Number.isFinite(lo) || lo < 0)) || (hi !== null && (!Number.isFinite(hi) || hi < 0))) {
      setError("Enter a valid price.");
    } else if (lo !== null && hi !== null && lo > hi) {
      setError("Minimum price cannot be higher than maximum.");
    } else {
      setError("");
      onChange({ ...values, minPrice: min, maxPrice: max });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="mb-2 text-sm font-semibold">Category</h3>
        <ul className="space-y-1 text-sm">
          {[{ slug: "", name: "All categories" }, ...categories].map((c) => (
            <li key={c.slug || "all"}>
              <button
                type="button"
                onClick={() => onChange({ ...values, category: c.slug })}
                aria-pressed={values.category === c.slug}
                className={`w-full rounded-lg px-3 py-1.5 text-left transition-colors hover:bg-accent ${
                  values.category === c.slug ? "bg-accent font-semibold text-accent-foreground" : ""
                }`}
              >
                {c.name}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold">Price (৳)</h3>
        <div className="flex items-center gap-2">
          <Input type="number" min={0} inputMode="numeric" placeholder="Min" aria-label="Minimum price" value={min} onChange={(e) => setMin(e.target.value)} />
          <span aria-hidden>–</span>
          <Input type="number" min={0} inputMode="numeric" placeholder="Max" aria-label="Maximum price" value={max} onChange={(e) => setMax(e.target.value)} />
        </div>
        {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
        <Button className="mt-2 w-full" variant="outline" onClick={apply}>
          Apply
        </Button>
      </div>
    </div>
  );
}
