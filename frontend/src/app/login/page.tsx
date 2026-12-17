import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";

export const metadata = { title: "Login" };

export default function LoginPage() {
  return (
    <AuthCard
      title="Welcome back"
      subtitle="Sign in to see your cart and orders."
      footerText="New to ZENTRO?"
      footerLinkLabel="Create an account"
      footerHref="/register"
    >
      <LoginForm />
    </AuthCard>
  );
}
