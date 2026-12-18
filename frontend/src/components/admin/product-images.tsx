"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmationDialog } from "@/components/common/confirmation-dialog";
import { Button } from "@/components/ui/button";
import { useDeleteImage, useReorderImages, useUploadImage } from "@/lib/api/admin-hooks";
import type { AdminProduct } from "@/lib/api/admin-types";

const MAX_IMAGES = 8;
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

export function ProductImages({ product }: { product: AdminProduct }) {
  const upload = useUploadImage();
  const reorder = useReorderImages();
  const remove = useDeleteImage();
  const input = useRef<HTMLInputElement>(null);
  const [toDelete, setToDelete] = useState<string | null>(null);
  const images = product.images;
  const busy = upload.isPending || reorder.isPending || remove.isPending;

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const room = MAX_IMAGES - images.length;
    const picked = Array.from(files).slice(0, Math.max(room, 0));
    if (files.length > room) toast.error(`A product can have at most ${MAX_IMAGES} photos`);
    // One request per file, one after the other, so the order matches the selection.
    for (const file of picked) {
      if (!TYPES.includes(file.type)) {
        toast.error(`${file.name}: only JPEG, PNG or WebP photos are allowed`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        toast.error(`${file.name}: the photo is bigger than 5 MB`);
        continue;
      }
      try {
        await upload.mutateAsync({ productId: product.id, file });
        toast.success(`${file.name} uploaded`);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Upload failed");
      }
    }
    if (input.current) input.current.value = "";
  }

  function move(index: number, delta: -1 | 1) {
    const ids = images.map((i) => i.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    reorder.mutate({ productId: product.id, imageIds: ids }, { onError: (e) => toast.error(e.message) });
  }

  return (
    <section className="rounded-2xl border bg-card p-5" aria-labelledby="photos">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id="photos" className="font-semibold">Photos</h3>
          <p className="text-xs text-muted-foreground">JPEG, PNG or WebP, up to 5 MB each, max {MAX_IMAGES}. The first photo is the main one.</p>
        </div>
        <div>
          <input
            ref={input}
            id="image-file"
            type="file"
            multiple
            accept={TYPES.join(",")}
            className="sr-only"
            onChange={(e) => void onFiles(e.target.files)}
            disabled={busy || images.length >= MAX_IMAGES}
          />
          <Button type="button" variant="outline" disabled={busy || images.length >= MAX_IMAGES} onClick={() => input.current?.click()}>
            <ImagePlus className="size-4" /> {upload.isPending ? "Uploading…" : "Add photos"}
          </Button>
        </div>
      </div>

      {images.length === 0 ? (
        <p className="rounded-xl border border-dashed py-10 text-center text-sm text-muted-foreground">No photos yet. The shop shows a placeholder until you add one.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {images.map((img, i) => (
            <li key={img.id} className="overflow-hidden rounded-xl border">
              <div className="relative aspect-square bg-muted">
                <Image src={img.url} alt={`${product.name} photo ${i + 1}`} fill sizes="200px" className="object-cover" />
                {i === 0 && <span className="absolute top-1.5 left-1.5 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">Main</span>}
              </div>
              <div className="flex items-center justify-between p-1.5">
                <div className="flex gap-1">
                  <Button type="button" variant="ghost" size="icon-sm" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={`Move photo ${i + 1} earlier`}>
                    <ArrowLeft className="size-4" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon-sm" disabled={busy || i === images.length - 1} onClick={() => move(i, 1)} aria-label={`Move photo ${i + 1} later`}>
                    <ArrowRight className="size-4" />
                  </Button>
                </div>
                <Button type="button" variant="destructive" size="icon-sm" disabled={busy} onClick={() => setToDelete(img.id)} aria-label={`Delete photo ${i + 1}`}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ConfirmationDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete this photo?"
        description="The photo is removed from the product and from storage."
        confirmLabel="Delete photo"
        destructive
        onConfirm={() => {
          if (toDelete) remove.mutate({ productId: product.id, imageId: toDelete }, { onSuccess: () => toast.success("Photo deleted"), onError: (e) => toast.error(e.message) });
        }}
      />
    </section>
  );
}
