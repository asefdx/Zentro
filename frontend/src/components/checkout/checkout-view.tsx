"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { AlertTriangle, Banknote } from "lucide-react";
import { FieldError } from "@/components/auth/auth-card";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAddresses, useCart, useMe, usePlaceOrder, useQuote } from "@/lib/api/hooks";
import type { Cart, User } from "@/lib/api/types";
import { addressSchema, DIVISIONS, type AddressValues } from "@/lib/address-schema";
import { formatMoney } from "@/lib/format";

const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm";

export function CheckoutView() {
  const me = useMe();
  const cart = useCart();
  // Lives here (not in the form) so the order state survives the cart becoming empty after success.
  const placeOrder = usePlaceOrder();

  if (me.isPending || (me.data && cart.isPending)) return <CheckoutSkeleton />;
  if (!me.data) {
    return (
      <EmptyState
        title="Sign in to check out"
        description="We need your account to save your order."
        actionLabel="Sign in"
        actionHref="/login?next=/checkout"
      />
    );
  }
  if (cart.isError) return <ErrorState description={cart.error.message} onRetry={() => cart.refetch()} />;
  const data = cart.data;
  if (!data) return <CheckoutSkeleton />;
  if (data.items.length === 0 && !placeOrder.isPending && !placeOrder.isSuccess) {
    return (
      <EmptyState
        title="Your cart is empty"
        description="Add something to your cart before checking out."
        actionLabel="Continue shopping"
        actionHref="/products"
      />
    );
  }
  // The form mounts only now, when the user and cart are loaded, so its default values are right.
  return <CheckoutForm user={me.data} cart={data} placeOrder={placeOrder} />;
}

function CheckoutForm({ user, cart: data, placeOrder }: { user: User; cart: Cart; placeOrder: ReturnType<typeof usePlaceOrder> }) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors },
  } = useForm<AddressValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: { recipientName: user.name, phone: user.phone ?? "", division: "Dhaka", district: "Dhaka" },
  });
  const district = useWatch({ control, name: "district" }) ?? "";
  const quote = useQuote(district);
  const saved = useAddresses();

  function onSubmit(values: AddressValues) {
    // One key per checkout attempt, created on submit (never during render) and reused when the
    // same attempt is sent again (double click, retry after a network drop): the server then
    // returns the same order instead of creating a second one. A failed attempt created no order.
    const idempotencyKey = placeOrder.variables?.idempotencyKey ?? crypto.randomUUID();
    placeOrder.mutate(
      { shippingAddress: values, idempotencyKey },
      {
        onSuccess: (order) => {
          toast.success("Order placed!");
          router.push(`/orders/${order.id}?placed=1`);
        },
        onError: (e) => toast.error(e.message),
      },
    );
  }

  const q = quote.data;
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <div className="space-y-6">
        <section className="rounded-2xl border bg-card p-5" aria-labelledby="addr">
          <h2 id="addr" className="mb-4 text-lg font-bold">Delivery address</h2>
          {saved.data && saved.data.length > 0 && (
            <div className="mb-4">
              <label htmlFor="saved" className="mb-1 block text-sm font-medium">Use a saved address</label>
              <select
                id="saved"
                className={selectClass}
                defaultValue=""
                onChange={(e) => {
                  const a = saved.data.find((x) => x.id === e.target.value);
                  if (!a) return;
                  // setValue writes straight into the inputs (reset() does not refresh them under the React Compiler).
                  const opts = { shouldValidate: true, shouldDirty: true } as const;
                  setValue("recipientName", a.recipientName, opts);
                  setValue("phone", a.phone, opts);
                  setValue("division", a.division, opts);
                  setValue("district", a.district, opts);
                  setValue("area", a.area, opts);
                  setValue("streetAddress", a.streetAddress, opts);
                }}
              >
                <option value="">Choose…</option>
                {saved.data.map((a) => (
                  <option key={a.id} value={a.id}>{a.recipientName} — {a.area}, {a.district}</option>
                ))}
              </select>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Recipient name" error={errors.recipientName?.message}>
              <Input id="recipientName" autoComplete="name" aria-invalid={!!errors.recipientName} {...register("recipientName")} />
            </Field>
            <Field label="Mobile number" error={errors.phone?.message}>
              <Input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="01712345678" aria-invalid={!!errors.phone} {...register("phone")} />
            </Field>
            <Field label="Division" error={errors.division?.message}>
              <select id="division" className={selectClass} aria-invalid={!!errors.division} {...register("division")}>
                {DIVISIONS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </Field>
            <Field label="District" error={errors.district?.message} hint="Delivery inside Dhaka district is ৳60, elsewhere ৳120.">
              <Input id="district" autoComplete="address-level2" aria-invalid={!!errors.district} {...register("district")} />
            </Field>
            <Field label="Area / Thana" error={errors.area?.message}>
              <Input id="area" autoComplete="address-level3" aria-invalid={!!errors.area} {...register("area")} />
            </Field>
            <Field label="House, road, details" error={errors.streetAddress?.message}>
              <Input id="streetAddress" autoComplete="street-address" aria-invalid={!!errors.streetAddress} {...register("streetAddress")} />
            </Field>
          </div>
        </section>

        <section className="rounded-2xl border bg-card p-5" aria-labelledby="pay">
          <h2 id="pay" className="mb-3 text-lg font-bold">Payment</h2>
          <div className="flex items-start gap-3 rounded-xl border border-primary bg-primary/5 p-4">
            <Banknote className="mt-0.5 size-5 text-primary" />
            <div>
              <p className="font-medium">Cash on Delivery</p>
              <p className="text-sm text-muted-foreground">Pay in cash when your order arrives. No online payment is needed.</p>
            </div>
          </div>
        </section>
      </div>

      <aside className="h-fit space-y-4 rounded-2xl border bg-card p-5 lg:sticky lg:top-40">
        <h2 className="text-lg font-bold">Your order</h2>
        <ul className="space-y-2 text-sm">
          {data.items.map((line) => (
            <li key={line.id} className="flex justify-between gap-3">
              <span className="min-w-0 truncate">{line.quantity} × {line.product.name}</span>
              <span className={line.available ? "" : "text-destructive line-through"}>{formatMoney(line.lineTotal)}</span>
            </li>
          ))}
        </ul>
        {data.hasIssues && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
              Some items are unavailable. <Link href="/cart" className="font-medium underline">Fix your cart</Link> first.
            </span>
          </div>
        )}
        <dl className="space-y-2 border-t pt-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Subtotal</dt>
            <dd>{q ? formatMoney(q.subtotal) : "…"}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Shipping</dt>
            <dd>{q ? formatMoney(q.shippingFee) : "Enter district"}</dd>
          </div>
          <div className="flex justify-between border-t pt-3 text-base font-bold">
            <dt>Total (pay on delivery)</dt>
            <dd className="text-primary">{q ? formatMoney(q.total) : "…"}</dd>
          </div>
        </dl>
        <Button type="submit" size="lg" className="w-full" disabled={placeOrder.isPending || data.hasIssues || !q}>
          {placeOrder.isPending ? "Placing order…" : "Place order"}
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          The final price and stock are checked again when you place the order.
        </p>
        <Link href="/cart" className={`${buttonVariants({ variant: "outline" })} w-full`}>Back to cart</Link>
      </aside>
    </form>
  );
}

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactElement<{ id?: string }> }) {
  const id = children.props.id;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      <FieldError message={error} />
    </div>
  );
}

function CheckoutSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <Skeleton className="h-96 w-full rounded-2xl" />
      <Skeleton className="h-80 w-full rounded-2xl" />
    </div>
  );
}
