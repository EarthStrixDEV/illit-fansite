import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/AuthCard";
import { AuthForm } from "@/components/auth/AuthForm";
import { getSessionUserId } from "@/lib/auth";
import { safeRedirect } from "@/lib/safe-redirect";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: "Create account",
    path: "/auth/sign-up",
    description:
      "Create an account for the fan club of this unofficial ILLIT fan site.",
    noindex: true,
  });
}

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ redirectTo?: string | string[] }>;
}) {
  const redirectTo = safeRedirect((await searchParams).redirectTo);
  if (await getSessionUserId()) redirect(redirectTo);

  return (
    <AuthCard
      title="Create account"
      intro="Join the fan site with an email address or your Google account."
    >
      <AuthForm mode="sign-up" redirectTo={redirectTo} />
    </AuthCard>
  );
}
