"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRegister } from "@/lib/api/hooks";
import { FieldError } from "./auth-card";
import { currentNextParam } from "./safe-redirect";

// Same rules as the backend (it validates again; this is only for quick feedback).
const BD_PHONE = /^(?:\+?88)?01[3-9]\d{8}$/;
const schema = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(100),
  email: z.string().trim().min(1, "Enter your email").email("Enter a valid email"),
  phone: z
    .string()
    .trim()
    .refine((v) => v === "" || BD_PHONE.test(v), "Enter a valid mobile number, e.g. 01712345678"),
  password: z.string().min(8, "Use at least 8 characters").max(72, "Use at most 72 characters"),
});
type Values = z.infer<typeof schema>;

export function RegisterForm() {
  const router = useRouter();
  const registerUser = useRegister();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { phone: "" } });

  function onSubmit({ phone, ...rest }: Values) {
    registerUser.mutate(
      { ...rest, ...(phone ? { phone } : {}) },
      {
        onSuccess: (user) => {
          toast.success(`Welcome to ZENTRO, ${user.name}`);
          router.push(currentNextParam());
        },
        onError: (e) => toast.error(e.message),
      },
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <div>
        <label htmlFor="name" className="mb-1 block text-sm font-medium">Full name</label>
        <Input id="name" autoComplete="name" aria-invalid={!!errors.name} {...register("name")} />
        <FieldError message={errors.name?.message} />
      </div>
      <div>
        <label htmlFor="email" className="mb-1 block text-sm font-medium">Email</label>
        <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...register("email")} />
        <FieldError message={errors.email?.message} />
      </div>
      <div>
        <label htmlFor="phone" className="mb-1 block text-sm font-medium">Mobile number <span className="text-muted-foreground">(optional)</span></label>
        <Input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="01712345678" aria-invalid={!!errors.phone} {...register("phone")} />
        <FieldError message={errors.phone?.message} />
      </div>
      <div>
        <label htmlFor="password" className="mb-1 block text-sm font-medium">Password</label>
        <Input id="password" type="password" autoComplete="new-password" aria-invalid={!!errors.password} {...register("password")} />
        <FieldError message={errors.password?.message} />
      </div>
      <Button type="submit" className="w-full" disabled={registerUser.isPending}>
        {registerUser.isPending ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}
