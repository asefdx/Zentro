"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { FieldError } from "@/components/auth/auth-card";
import { ConfirmationDialog } from "@/components/common/confirmation-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAdminCategories, useCreateCategory, useDeleteCategory, useUpdateCategory } from "@/lib/api/admin-hooks";
import type { AdminCategory } from "@/lib/api/admin-types";
import { PageHeader, Table, TableSkeleton, td, th } from "./admin-common";

const categorySchema = z.object({
  name: z.string().trim().min(2, "Enter at least 2 characters").max(80, "Use at most 80 characters"),
  description: z.string().trim().max(500, "Use at most 500 characters"),
});
type CategoryValues = z.infer<typeof categorySchema>;

export function CategoriesView() {
  const categories = useAdminCategories();
  const remove = useDeleteCategory();
  // `editing` keeps its value while the dialog fades out, so the content does not flash empty.
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<AdminCategory | "new" | null>(null);
  const [session, setSession] = useState(0); // new key on every open: the form always starts fresh
  const openDialog = (target: AdminCategory | "new") => {
    setSession((n) => n + 1);
    setEditing(target);
    setOpen(true);
  };
  const [deleting, setDeleting] = useState<AdminCategory | null>(null);

  return (
    <div>
      <PageHeader
        title="Categories"
        description="A category can only be deleted when it has no products (hidden products count too)."
        actions={
          <Button onClick={() => openDialog("new")}>
            <Plus className="size-4" /> New category
          </Button>
        }
      />

      {categories.isPending ? (
        <TableSkeleton rows={5} />
      ) : categories.isError ? (
        <ErrorState description={categories.error.message} onRetry={() => categories.refetch()} />
      ) : categories.data.length === 0 ? (
        <EmptyState title="No categories yet" description="Create a category before adding products." />
      ) : (
        <Table label="Categories">
          <thead className="border-b bg-muted/40">
            <tr>
              <th className={th}>Name</th>
              <th className={th}>Description</th>
              <th className={`${th} text-right`}>Products</th>
              <th className={`${th} text-right`}>Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {categories.data.map((c) => (
              <tr key={c.id} className="hover:bg-muted/30">
                <td className={td}>
                  <p className="font-medium">{c.name}</p>
                  <p className="text-xs text-muted-foreground">/{c.slug}</p>
                </td>
                <td className={`${td} max-w-xs truncate text-muted-foreground`}>{c.description || "—"}</td>
                <td className={`${td} text-right`}>{c._count.products}</td>
                <td className={`${td} text-right`}>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon-sm" onClick={() => openDialog(c)} aria-label={`Edit ${c.name}`}>
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      disabled={c._count.products > 0 || remove.isPending}
                      title={c._count.products > 0 ? "Move or delete its products first" : undefined}
                      onClick={() => setDeleting(c)}
                      aria-label={`Delete ${c.name}`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "New category" : "Edit category"}</DialogTitle>
            <DialogDescription>The shop link (slug) is created from the name and does not change when you rename it.</DialogDescription>
          </DialogHeader>
          {/* Mounted only while open and keyed, so the inputs always start with the right values. */}
          {editing !== null && (
            <CategoryForm key={session} category={editing === "new" ? undefined : editing} onDone={() => setOpen(false)} />
          )}
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name ?? "category"}?`}
        description="This cannot be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (!deleting) return;
          remove.mutate(deleting.id, {
            onSuccess: () => toast.success("Category deleted"),
            onError: (e) => toast.error(e.message),
          });
        }}
      />
    </div>
  );
}

function CategoryForm({ category, onDone }: { category?: AdminCategory; onDone: () => void }) {
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const pending = create.isPending || update.isPending;
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CategoryValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: { name: category?.name ?? "", description: category?.description ?? "" },
  });

  function onSubmit(values: CategoryValues) {
    const done = {
      onSuccess: () => {
        toast.success(category ? "Category saved" : "Category created");
        onDone();
      },
      onError: (e: Error) => toast.error(e.message),
    };
    if (category) update.mutate({ id: category.id, ...values }, done);
    else create.mutate({ name: values.name, description: values.description || undefined }, done);
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-3">
      <div>
        <label htmlFor="c-name" className="mb-1 block text-sm font-medium">Name</label>
        <Input id="c-name" aria-invalid={!!errors.name} {...register("name")} />
        <FieldError message={errors.name?.message} />
      </div>
      <div>
        <label htmlFor="c-description" className="mb-1 block text-sm font-medium">Description <span className="text-muted-foreground">(optional)</span></label>
        <Input id="c-description" aria-invalid={!!errors.description} {...register("description")} />
        <FieldError message={errors.description?.message} />
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onDone}>Cancel</Button>
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : category ? "Save" : "Create"}</Button>
      </div>
    </form>
  );
}
