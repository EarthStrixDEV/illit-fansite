import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/AuthCard";
import { AuthForm } from "@/components/auth/AuthForm";
import { getSessionUserId } from "@/lib/auth";
import { safeRedirect } from "@/lib/safe-redirect";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ redirectTo?: string | string[] }>;
}) {
  const redirectTo = safeRedirect((await searchParams).redirectTo);
  if (await getSessionUserId()) redirect(redirectTo);

  return (
    <AuthCard
      title="Sign in"
      intro="Welcome back. Sign in to join in with the rest of the fandom."
    >
      <AuthForm mode="sign-in" redirectTo={redirectTo} />
    </AuthCard>
  );
}
