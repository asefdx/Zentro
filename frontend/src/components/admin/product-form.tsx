"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { FieldError } from "@/components/auth/auth-card";
import { ConfirmationDialog } from "@/components/common/confirmation-dialog";
import { ErrorState } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useAdminCategories,
  useAdminProduct,
  useCreateProduct,
  useDeleteProduct,
  useUpdateProduct,
} from "@/lib/api/admin-hooks";
import type { AdminCategory, AdminProduct, ProductPayload } from "@/lib/api/admin-types";
import { ApiError } from "@/lib/api/client";
import { ProductImages } from "./product-images";

const MONEY = /^\d{1,7}(\.\d{1,2})?$/;

// All fields are strings while typing; they are converted to numbers only when sending.
const productSchema = z
  .object({
    name: z.string().trim().min(2, "Enter at least 2 characters").max(200, "Use at most 200 characters"),
    description: z.string().trim().min(1, "Write a short description").max(5000, "Use at most 5000 characters"),
    price: z.string().trim().regex(MONEY, "Enter an amount like 1499 or 1499.50"),
    compareAtPrice: z
      .string()
      .trim()
      .refine((v) => v === "" || MONEY.test(v), "Enter an amount like 1999 or leave empty"),
    stock: z
      .string()
      .trim()
      .regex(/^\d+$/, "Enter a whole number, 0 or more")
      .refine((v) => Number(v) <= 1_000_000, "Stock cannot be above 1,000,000"),
    categoryId: z.string().min(1, "Choose a category"),
    isActive: z.boolean(),
  })
  .refine((v) => v.compareAtPrice === "" || !MONEY.test(v.price) || Number(v.compareAtPrice) > Number(v.price), {
    path: ["compareAtPrice"],
    message: "The old price must be higher than the price",
  });
type ProductValues = z.infer<typeof productSchema>;

const EMPTY: ProductValues = { name: "", description: "", price: "", compareAtPrice: "", stock: "0", categoryId: "", isActive: true };

function toValues(p: AdminProduct): ProductValues {
  return {
    name: p.name,
    description: p.description,
    price: p.price,
    compareAtPrice: p.compareAtPrice ?? "",
    stock: String(p.stock),
    categoryId: p.categoryId,
    isActive: p.isActive,
  };
}

function toPayload(v: ProductValues): ProductPayload {
  return {
    name: v.name,
    description: v.description,
    price: Number(v.price),
    compareAtPrice: v.compareAtPrice === "" ? null : Number(v.compareAtPrice),
    stock: Number(v.stock),
    categoryId: v.categoryId,
    isActive: v.isActive,
  };
}

export function NewProductView() {
  return (
    <div>
      <h2 className="mb-1 text-xl font-bold">New product</h2>
      <p className="mb-5 text-sm text-muted-foreground">Save the product first, then you can add photos.</p>
      <ProductForm />
    </div>
  );
}

/** Loads the product, and only then mounts the form, so the inputs start with the saved values. */
export function EditProductView({ id }: { id: string }) {
  const product = useAdminProduct(id);

  if (product.isPending) return <Skeleton className="h-96 w-full rounded-2xl" aria-busy="true" />;
  if (product.isError) {
    const notFound = product.error instanceof ApiError && product.error.status === 404;
    return (
      <ErrorState
        title={notFound ? "Product not found" : "Could not load the product"}
        description={notFound ? "There is no product with this id." : product.error.message}
        onRetry={notFound ? undefined : () => product.refetch()}
      />
    );
  }
  return (
    <div>
      <h2 className="mb-1 text-xl font-bold">Edit product</h2>
      <p className="mb-5 text-sm text-muted-foreground">Shop link: /products/{product.data.slug} (stays the same when you rename it)</p>
      <div className="space-y-6">
        <ProductForm product={product.data} />
        <ProductImages product={product.data} />
      </div>
    </div>
  );
}

/**
 * The category <select> needs its <option>s to exist when the form mounts, otherwise the saved
 * value cannot be selected. So the form is only mounted once the categories have loaded.
 */
function ProductForm({ product }: { product?: AdminProduct }) {
  const categories = useAdminCategories();
  if (categories.isPending) return <Skeleton className="h-96 w-full rounded-2xl" aria-busy="true" />;
  if (categories.isError) return <ErrorState title="Could not load categories" description={categories.error.message} onRetry={() => categories.refetch()} />;
  return <ProductFormFields product={product} categories={categories.data} />;
}

function ProductFormFields({ product, categories }: { product?: AdminProduct; categories: AdminCategory[] }) {
  const router = useRouter();
  const create = useCreateProduct();
  const update = useUpdateProduct();
  const remove = useDeleteProduct();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<ProductValues>({
    resolver: zodResolver(productSchema),
    defaultValues: product ? toValues(product) : EMPTY,
  });
  const pending = create.isPending || update.isPending;

  function onSubmit(values: ProductValues) {
    if (product) {
      update.mutate(
        { id: product.id, changes: toPayload(values) },
        {
          onSuccess: (saved) => {
            toast.success("Product saved");
            // keepFieldsRef: keep the inputs connected, so a second edit still works.
            reset(toValues(saved), { keepFieldsRef: true });
          },
          onError: (e) => toast.error(e.message),
        },
      );
    } else {
      create.mutate(toPayload(values), {
        onSuccess: (saved) => {
          toast.success("Product created. You can add photos now.");
          router.replace(`/admin/products/${saved.id}`);
        },
        onError: (e) => toast.error(e.message),
      });
    }
  }

  function onDelete() {
    if (!product) return;
    remove.mutate(product.id, {
      onSuccess: (r) => {
        toast.success(r.deleted ? "Product deleted" : "This product is in past orders, so it was hidden from the shop instead of deleted");
        router.replace("/admin/products");
      },
      onError: (e) => toast.error(e.message),
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4 rounded-2xl border bg-card p-5" aria-label="Product details">
      <Field id="p-name" label="Name" error={errors.name?.message}>
        <Input id="p-name" aria-invalid={!!errors.name} {...register("name")} />
      </Field>
      <Field id="p-description" label="Description" error={errors.description?.message}>
        <textarea
          id="p-description"
          rows={5}
          aria-invalid={!!errors.description}
          className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm"
          {...register("description")}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="p-price" label="Price (৳)" error={errors.price?.message}>
          <Input id="p-price" inputMode="decimal" placeholder="1499" aria-invalid={!!errors.price} {...register("price")} />
        </Field>
        <Field id="p-compare" label="Old price (৳, optional)" error={errors.compareAtPrice?.message}>
          <Input id="p-compare" inputMode="decimal" placeholder="1999" aria-invalid={!!errors.compareAtPrice} {...register("compareAtPrice")} />
        </Field>
        <Field id="p-stock" label="Stock" error={errors.stock?.message}>
          <Input id="p-stock" inputMode="numeric" aria-invalid={!!errors.stock} {...register("stock")} />
        </Field>
      </div>
      <Field id="p-category" label="Category" error={errors.categoryId?.message}>
        <select
          id="p-category"
          aria-invalid={!!errors.categoryId}
          className="h-8 w-full rounded-lg border border-input bg-transparent px-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm"
          {...register("categoryId")}
        >
          <option value="">Choose a category</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </Field>
      <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
        <input type="checkbox" className="size-4 accent-[var(--color-primary)]" {...register("isActive")} />
        Visible in the shop
      </label>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <div className="flex gap-2">
          <Button type="submit" disabled={pending || (!!product && !isDirty)}>
            {pending ? "Saving…" : product ? "Save changes" : "Create product"}
          </Button>
          <Button type="button" variant="outline" onClick={() => router.push("/admin/products")}>
            Back to products
          </Button>
        </div>
        {product && (
          <Button type="button" variant="destructive" onClick={() => setConfirmDelete(true)} disabled={remove.isPending}>
            Delete product
          </Button>
        )}
      </div>

      {product && (
        <ConfirmationDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title={`Delete ${product.name}?`}
          description="A product that was never ordered is deleted with its photos. A product that is in past orders is only hidden from the shop, so order history stays complete."
          confirmLabel="Delete"
          destructive
          onConfirm={onDelete}
        />
      )}
    </form>
  );
}

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>
      {children}
      <FieldError message={error} />
    </div>
  );
}
