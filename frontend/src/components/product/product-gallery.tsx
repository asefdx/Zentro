"use client";

import { useState } from "react";
import { ProductImage } from "./product-image";

export function ProductGallery({ images, name }: { images: string[]; name: string }) {
  const [active, setActive] = useState(0);
  const single = images.length < 2;
  return (
    <div className="space-y-3">
      <div className="group relative aspect-square overflow-hidden rounded-2xl border bg-muted">
        <ProductImage key={images[active]} src={images[active]} alt={name} priority sizes="(min-width: 1024px) 50vw, 100vw" />
      </div>
      {!single && (
      <div className="flex gap-2">
        {images.map((src, i) => (
          <button
            key={src}
            type="button"
            onClick={() => setActive(i)}
            aria-label={`Show image ${i + 1}`}
            aria-current={i === active}
            className={`group relative size-20 overflow-hidden rounded-xl border-2 bg-muted ${i === active ? "border-primary" : "border-transparent"}`}
          >
            <ProductImage src={src} alt="" sizes="80px" />
          </button>
        ))}
      </div>
      )}
    </div>
  );
}
