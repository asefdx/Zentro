"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { FieldError } from "@/components/auth/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useChangePassword, useMe, useUpdateProfile } from "@/lib/api/hooks";
import { BD_PHONE } from "@/lib/address-schema";

const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(100),
  phone: z.string().trim().refine((v) => v === "" || BD_PHONE.test(v), "Enter a valid mobile number, e.g. 01712345678"),
});
type ProfileValues = z.infer<typeof profileSchema>;

export function ProfileForm() {
  const me = useMe();
  const update = useUpdateProfile();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: me.data?.name ?? "", phone: me.data?.phone ?? "" },
  });

  function onSubmit(values: ProfileValues) {
    update.mutate(
      { name: values.name, phone: values.phone === "" ? null : values.phone },
      {
        onSuccess: (user) => {
          toast.success("Profile updated");
          // keepFieldsRef: keep the inputs connected to the form so a second edit still works.
          reset({ name: user.name, phone: user.phone ?? "" }, { keepFieldsRef: true });
        },
        onError: (e) => toast.error(e.message),
      },
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4 rounded-2xl border bg-card p-5" aria-labelledby="profile-title">
      <h2 id="profile-title" className="text-lg font-bold">Profile</h2>
      <div>
        <label htmlFor="email" className="mb-1 block text-sm font-medium">Email</label>
        <Input id="email" value={me.data?.email ?? ""} disabled readOnly />
        <p className="mt-1 text-xs text-muted-foreground">Email cannot be changed for now.</p>
      </div>
      <div>
        <label htmlFor="name" className="mb-1 block text-sm font-medium">Full name</label>
        <Input id="name" autoComplete="name" aria-invalid={!!errors.name} {...register("name")} />
        <FieldError message={errors.name?.message} />
      </div>
      <div>
        <label htmlFor="phone" className="mb-1 block text-sm font-medium">Mobile number <span className="text-muted-foreground">(optional)</span></label>
        <Input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="01712345678" aria-invalid={!!errors.phone} {...register("phone")} />
        <FieldError message={errors.phone?.message} />
      </div>
      <Button type="submit" disabled={update.isPending || !isDirty}>{update.isPending ? "Saving…" : "Save changes"}</Button>
    </form>
  );
}

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: z.string().min(8, "Use at least 8 characters").max(72, "Use at most 72 characters"),
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, { path: ["confirm"], message: "Passwords do not match" });
type PasswordValues = z.infer<typeof passwordSchema>;

export function PasswordForm() {
  const change = useChangePassword();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PasswordValues>({ resolver: zodResolver(passwordSchema) });

  function onSubmit({ currentPassword, newPassword }: PasswordValues) {
    change.mutate(
      { currentPassword, newPassword },
      {
        onSuccess: () => {
          toast.success("Password changed");
          reset({ currentPassword: "", newPassword: "", confirm: "" }, { keepFieldsRef: true });
        },
        onError: (e) => toast.error(e.message),
      },
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4 rounded-2xl border bg-card p-5" aria-labelledby="password-title">
      <h2 id="password-title" className="text-lg font-bold">Change password</h2>
      <div>
        <label htmlFor="currentPassword" className="mb-1 block text-sm font-medium">Current password</label>
        <Input id="currentPassword" type="password" autoComplete="current-password" aria-invalid={!!errors.currentPassword} {...register("currentPassword")} />
        <FieldError message={errors.currentPassword?.message} />
      </div>
      <div>
        <label htmlFor="newPassword" className="mb-1 block text-sm font-medium">New password</label>
        <Input id="newPassword" type="password" autoComplete="new-password" aria-invalid={!!errors.newPassword} {...register("newPassword")} />
        <FieldError message={errors.newPassword?.message} />
      </div>
      <div>
        <label htmlFor="confirm" className="mb-1 block text-sm font-medium">Repeat new password</label>
        <Input id="confirm" type="password" autoComplete="new-password" aria-invalid={!!errors.confirm} {...register("confirm")} />
        <FieldError message={errors.confirm?.message} />
      </div>
      <Button type="submit" disabled={change.isPending}>{change.isPending ? "Changing…" : "Change password"}</Button>
    </form>
  );
}
