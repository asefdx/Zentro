"use client";

import { useState } from "react";
import Image from "next/image";
import { ImageOff } from "lucide-react";

/** Product image with a safe fallback so a failed image never leaves a broken icon. */
export function ProductImage({
  src,
  alt,
  priority = false,
  sizes = "(min-width: 1024px) 25vw, 50vw",
}: {
  src: string;
  alt: string;
  priority?: boolean;
  sizes?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="grid size-full place-items-center bg-muted text-muted-foreground">
        <ImageOff className="size-8" />
      </div>
    );
  }
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      // Our own static placeholder is an SVG: the image optimizer refuses SVGs, and it needs no resizing.
      unoptimized={src.endsWith(".svg")}
      onError={() => setFailed(true)}
      className="object-cover transition-transform duration-300 group-hover:scale-105"
    />
  );
}
