import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { CapsuleStudio } from "@/components/fan/capsule/CapsuleStudio";
import { loadCapsulePage, type CapsulePageData } from "@/lib/fan/capsule-page";
import { requireFanUser } from "@/lib/fan/session";

export async function generateMetadata(): Promise<Metadata> {
  // Fan Club pages are login-gated, so search engines get nothing from them.
  return pageMetadata({
    title: "Time capsule",
    path: "/fan/capsule",
    description:
      "Write a letter to the fandom or to your future self, seal it, and open it on the next debut anniversary. An unofficial fan site.",
    noindex: true,
  });
}

// Personal and time based (days left, locked or opened): rendered per request.
export const dynamic = "force-dynamic";

export default async function CapsulePage() {
  const user = await requireFanUser("/fan/capsule");

  let data: CapsulePageData | null = null;
  try {
    data = await loadCapsulePage(user.id, user.name);
  } catch (e) {
    console.error(
      "capsule page failed:",
      e instanceof Error ? e.message : "unknown error",
    );
  }

  if (!data) {
    return (
      <div className="mx-auto flex max-w-[560px] flex-col items-start gap-4 px-4 py-16 sm:px-6">
        <h1 className="font-display text-[28px] leading-tight font-black">
          The time capsule is resting
        </h1>
        <p className="text-muted">
          Letters can’t be sealed right now. Please come back a little later.
        </p>
        <Link href="/fan" className="font-bold text-pop-ink underline">
          ← GLLIT hub
        </Link>
      </div>
    );
  }

  return <CapsuleStudio {...data} />;
}
