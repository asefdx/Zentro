"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { categories } from "@/lib/mock-data";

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
        <Button className="mt-2 w-full" variant="outline" onClick={() => onChange({ ...values, minPrice: min, maxPrice: max })}>
          Apply
        </Button>
      </div>
    </div>
  );
}
