import { PasswordForm, ProfileForm } from "@/components/account/profile-forms";

export const metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <div className="max-w-xl space-y-6">
      <ProfileForm />
      <PasswordForm />
    </div>
  );
}
