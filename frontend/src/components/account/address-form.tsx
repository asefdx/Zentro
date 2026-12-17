"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FieldError } from "@/components/auth/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addressSchema, DIVISIONS, type AddressValues } from "@/lib/address-schema";

const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm";

const EMPTY: AddressValues = { recipientName: "", phone: "", division: "Dhaka", district: "", area: "", streetAddress: "" };

export function AddressForm({
  defaultValues,
  submitLabel,
  pending,
  onSubmit,
  onCancel,
}: {
  defaultValues?: AddressValues;
  submitLabel: string;
  pending: boolean;
  onSubmit: (values: AddressValues) => void;
  onCancel: () => void;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AddressValues>({ resolver: zodResolver(addressSchema), defaultValues: defaultValues ?? EMPTY });

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-3">
      <Field id="a-name" label="Recipient name" error={errors.recipientName?.message}>
        <Input id="a-name" autoComplete="name" aria-invalid={!!errors.recipientName} {...register("recipientName")} />
      </Field>
      <Field id="a-phone" label="Mobile number" error={errors.phone?.message}>
        <Input id="a-phone" type="tel" inputMode="tel" placeholder="01712345678" aria-invalid={!!errors.phone} {...register("phone")} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="a-division" label="Division" error={errors.division?.message}>
          <select id="a-division" className={selectClass} aria-invalid={!!errors.division} {...register("division")}>
            {DIVISIONS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </Field>
        <Field id="a-district" label="District" error={errors.district?.message}>
          <Input id="a-district" aria-invalid={!!errors.district} {...register("district")} />
        </Field>
      </div>
      <Field id="a-area" label="Area / Thana" error={errors.area?.message}>
        <Input id="a-area" aria-invalid={!!errors.area} {...register("area")} />
      </Field>
      <Field id="a-street" label="House, road, details" error={errors.streetAddress?.message}>
        <Input id="a-street" aria-invalid={!!errors.streetAddress} {...register("streetAddress")} />
      </Field>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : submitLabel}</Button>
      </div>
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
