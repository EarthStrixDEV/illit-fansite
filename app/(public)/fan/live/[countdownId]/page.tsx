import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { notFound } from "next/navigation";
import { LiveRoom } from "@/components/fan/live/LiveRoom";
import { withUser } from "@/lib/db/client";
import { getFanUser, signInHref } from "@/lib/fan/session";
import { isUuid } from "@/lib/fan/live-core";
import { getLiveView } from "@/lib/fan/live-queries";
import { getPublicSettings } from "@/lib/settings/public";

export async function generateMetadata(): Promise<Metadata> {
  // Fan Club pages are login-gated, so search engines get nothing from them.
  return pageMetadata({
    title: "Comeback waiting room",
    path: "/fan/live",
    description:
      "Count down to the comeback together: a synced clock, a live online count, cheers and chat. An unofficial fan site.",
    noindex: true,
  });
}

// Per request: the clock needs the server's time, and chat and cheers depend on who is signed in.
export const dynamic = "force-dynamic";

/** No database where that is expected (local dev before a Neon branch exists): the room does not exist, the page 404s. */
const noDatabase = () =>
  !process.env.DATABASE_URL_APP && process.env.NODE_ENV !== "production";

async function loadRoom(countdownId: string) {
  if (!isUuid(countdownId) || noDatabase()) return null;
  const [view, settings, user] = await Promise.all([
    withUser(null, (db) => getLiveView(db, countdownId)),
    getPublicSettings(),
    getFanUser(), // null for guests and banned accounts: they watch, they do not chat
  ]);
  if (!view) return null;
  return {
    ...view,
    signedIn: user !== null,
    signInHref: signInHref(`/fan/live/${countdownId}`),
    fandomName: settings.fandom.name,
    floodColor: settings.fandom.color,
    serverNow: Date.now(),
  };
}

export default async function LivePage({
  params,
}: {
  params: Promise<{ countdownId: string }>;
}) {
  const loaded = await loadRoom((await params).countdownId);
  if (!loaded) notFound();
  return <LiveRoom {...loaded} />;
}
