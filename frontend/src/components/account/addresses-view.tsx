"use client";

import { useState } from "react";
import { MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmationDialog } from "@/components/common/confirmation-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useAddresses, useCreateAddress, useDeleteAddress, useUpdateAddress } from "@/lib/api/hooks";
import type { Address } from "@/lib/api/types";
import { AddressForm } from "./address-form";

const MAX_ADDRESSES = 5;

export function AddressesView() {
  const addresses = useAddresses();
  const create = useCreateAddress();
  const update = useUpdateAddress();
  const remove = useDeleteAddress();
  // `null` = closed, "new" = adding, an Address = editing it.
  const [editing, setEditing] = useState<Address | "new" | null>(null);
  const [toDelete, setToDelete] = useState<Address | null>(null);

  if (addresses.isPending) return <Skeleton className="h-40 w-full rounded-2xl" />;
  if (addresses.isError) return <ErrorState description={addresses.error.message} onRetry={() => addresses.refetch()} />;
  const list = addresses.data;
  const full = list.length >= MAX_ADDRESSES;

  return (
    <section>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Saved addresses</h2>
        <Button onClick={() => setEditing("new")} disabled={full} title={full ? `You can save up to ${MAX_ADDRESSES} addresses` : undefined}>
          <Plus className="size-4" /> Add address
        </Button>
      </div>

      {list.length === 0 ? (
        <EmptyState title="No saved addresses" description="Save an address once and pick it at checkout." />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {list.map((a) => (
            <li key={a.id} className="flex flex-col gap-2 rounded-2xl border bg-card p-4 text-sm">
              <p className="flex items-center gap-2 font-medium"><MapPin className="size-4 text-primary" /> {a.recipientName}</p>
              <p className="text-muted-foreground">{a.phone}</p>
              <p className="text-muted-foreground">{a.streetAddress}, {a.area}, {a.district}, {a.division}</p>
              <div className="mt-auto flex gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={() => setEditing(a)}><Pencil className="size-3.5" /> Edit</Button>
                <Button variant="outline" size="sm" onClick={() => setToDelete(a)} aria-label={`Delete address of ${a.recipientName}`}>
                  <Trash2 className="size-3.5" /> Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Add address" : "Edit address"}</DialogTitle>
          </DialogHeader>
          {editing !== null && (
            <AddressForm
              key={editing === "new" ? "new" : editing.id}
              defaultValues={editing === "new" ? undefined : editing}
              submitLabel={editing === "new" ? "Save address" : "Save changes"}
              pending={create.isPending || update.isPending}
              onCancel={() => setEditing(null)}
              onSubmit={(values) => {
                const done = { onSuccess: () => { toast.success("Address saved"); setEditing(null); }, onError: (e: Error) => toast.error(e.message) };
                if (editing === "new") create.mutate(values, done);
                else update.mutate({ id: editing.id, address: values }, done);
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Delete this address?"
        description={toDelete ? `${toDelete.recipientName}, ${toDelete.area}, ${toDelete.district}` : ""}
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (toDelete) {
            remove.mutate(toDelete.id, {
              onSuccess: () => toast.success("Address deleted"),
              onError: (e) => toast.error(e.message),
            });
          }
        }}
      />
    </section>
  );
}
