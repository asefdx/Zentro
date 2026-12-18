"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Check, ImageOff, Plus } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Pagination } from "@/components/common/pagination";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAdminProducts, useUpdateProduct } from "@/lib/api/admin-hooks";
import type { AdminProduct } from "@/lib/api/admin-types";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PageHeader, SearchInput, Table, TableSkeleton, td, th, useDebouncedValue } from "./admin-common";

type ActiveFilter = "all" | "active" | "inactive";

export function ProductsView() {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ActiveFilter>("all");
  const [page, setPage] = useState(1);
  const q = useDebouncedValue(search.trim());
  const products = useAdminProducts({
    page,
    q: q || undefined,
    isActive: filter === "all" ? undefined : filter === "active",
  });

  const chip = (active: boolean) =>
    cn("rounded-full border px-3 py-1 text-sm font-medium transition-colors", active ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-accent");

  return (
    <div>
      <PageHeader
        title="Products"
        description="Active and inactive products. Inactive ones are hidden from the shop."
        actions={
          <Link href="/admin/products/new" className={buttonVariants()}>
            <Plus className="size-4" /> New product
          </Link>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          label="Search products"
          placeholder="Search by name or description"
        />
        <div className="flex gap-2" role="group" aria-label="Filter by visibility">
          {(["all", "active", "inactive"] as const).map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              className={chip(filter === f)}
              onClick={() => {
                setFilter(f);
                setPage(1);
              }}
            >
              {f === "all" ? "All" : f === "active" ? "Active" : "Inactive"}
            </button>
          ))}
        </div>
      </div>

      {products.isPending ? (
        <TableSkeleton />
      ) : products.isError ? (
        <ErrorState description={products.error.message} onRetry={() => products.refetch()} />
      ) : products.data.meta.total === 0 ? (
        <EmptyState
          title={q || filter !== "all" ? "No products match" : "No products yet"}
          description={q || filter !== "all" ? "Try a different search or filter." : "Add your first product to start selling."}
          actionLabel={q || filter !== "all" ? undefined : "New product"}
          actionHref={q || filter !== "all" ? undefined : "/admin/products/new"}
        />
      ) : (
        <>
          <Table label="Products">
            <thead className="border-b bg-muted/40">
              <tr>
                <th className={th}>Product</th>
                <th className={th}>Category</th>
                <th className={`${th} text-right`}>Price</th>
                <th className={th}>Stock</th>
                <th className={th}>Visible</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {products.data.items.map((p) => (
                <ProductRow key={p.id} product={p} />
              ))}
            </tbody>
          </Table>
          <p className="mt-2 text-xs text-muted-foreground">{products.data.meta.total} {products.data.meta.total === 1 ? "product" : "products"}</p>
          <Pagination page={products.data.meta.page} totalPages={products.data.meta.totalPages} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}

function ProductRow({ product: p }: { product: AdminProduct }) {
  const update = useUpdateProduct();
  const image = p.images[0]?.url;

  return (
    <tr className={cn("hover:bg-muted/30", !p.isActive && "bg-muted/20")}>
      <td className={td}>
        <div className="flex items-center gap-3">
          <div className="relative size-12 shrink-0 overflow-hidden rounded-lg border bg-muted">
            {image ? (
              <Image src={image} alt="" fill sizes="48px" className="object-cover" />
            ) : (
              <ImageOff className="absolute top-1/2 left-1/2 size-5 -translate-x-1/2 -translate-y-1/2 text-muted-foreground" aria-label="No image" />
            )}
          </div>
          <Link href={`/admin/products/${p.id}`} className="font-medium text-primary hover:underline">{p.name}</Link>
        </div>
      </td>
      <td className={`${td} text-muted-foreground`}>{p.category.name}</td>
      <td className={`${td} text-right`}>
        <span className="font-semibold">{formatMoney(p.price)}</span>
        {p.compareAtPrice && <span className="block text-xs text-muted-foreground line-through">{formatMoney(p.compareAtPrice)}</span>}
      </td>
      <td className={td}>
        <StockEditor key={p.stock} product={p} />
      </td>
      <td className={td}>
        <label className="inline-flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            className="size-4 accent-[var(--color-primary)]"
            checked={p.isActive}
            disabled={update.isPending}
            onChange={(e) => {
              // Read the new value now: the event object is not reliable inside the async callbacks.
              const visible = e.target.checked;
              update.mutate(
                { id: p.id, changes: { isActive: visible } },
                {
                  onSuccess: () => toast.success(visible ? `${p.name} is now visible in the shop` : `${p.name} is now hidden from the shop`),
                  onError: (err) => toast.error(err.message),
                },
              );
            }}
            aria-label={`${p.name} visible in shop`}
          />
          <span className="text-xs text-muted-foreground">{p.isActive ? "Active" : "Hidden"}</span>
        </label>
      </td>
    </tr>
  );
}

/** Quick stock edit: type a number, press the check button (or Enter). */
function StockEditor({ product: p }: { product: AdminProduct }) {
  const update = useUpdateProduct();
  const [value, setValue] = useState(String(p.stock));
  const valid = /^\d{1,7}$/.test(value);
  const changed = value !== String(p.stock);

  function save() {
    if (!valid || !changed) return;
    update.mutate(
      { id: p.id, changes: { stock: Number(value) } },
      {
        onSuccess: () => toast.success(`Stock of ${p.name} set to ${value}`),
        onError: (err) => {
          setValue(String(p.stock));
          toast.error(err.message);
        },
      },
    );
  }

  return (
    <form
      className="flex items-center gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Input
        inputMode="numeric"
        aria-label={`Stock of ${p.name}`}
        aria-invalid={!valid}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className={cn("h-8 w-20", p.stock <= 5 && !changed && "border-amber-400 bg-amber-50")}
      />
      {changed && (
        <Button type="submit" size="icon-sm" disabled={!valid || update.isPending} aria-label="Save stock">
          <Check className="size-4" />
        </Button>
      )}
    </form>
  );
}
