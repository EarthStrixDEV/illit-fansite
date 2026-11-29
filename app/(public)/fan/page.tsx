import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { FanHub } from "@/components/fan/hub/FanHub";
import { getHubContent } from "@/lib/fan/hub-queries";
import { anniversaryCountdown, whenText } from "@/lib/fan/hub-view";
import { loadViewer } from "@/lib/fan/hub-viewer";
import { getFanUser } from "@/lib/fan/session";
import { getPublicSettings } from "@/lib/settings/public";
import { dayKeyInZone, KST } from "@/lib/time";

export async function generateMetadata(): Promise<Metadata> {
  // Fan Club pages are login-gated, so search engines get nothing from them.
  return pageMetadata({
    title: "Fan Club hub",
    path: "/fan",
    description:
      "The fan club hub: a countdown to the next date, your bias and era colors, and the tools for fans. An unofficial fan site.",
    noindex: true,
  });
}

// The welcome bar and the countdown clock are personal and live, so the page renders per request.
// The published data behind it (members, releases, the countdown row) is cached by tag.
export const dynamic = "force-dynamic";

export default async function FanPage() {
  const nowDate = new Date();
  const now = nowDate.getTime();
  const [content, settings, user] = await Promise.all([
    getHubContent(),
    getPublicSettings(),
    getFanUser(),
  ]);
  const { viewer, theme } = await loadViewer(user?.id ?? null, now);
  const { fandom } = settings;

  // With no published countdown the hero counts down to the next debut anniversary, so it is never empty.
  const countdown =
    content.countdown ??
    anniversaryCountdown(fandom.debut_date, fandom.name, nowDate);

  return (
    <FanHub
      fandomName={fandom.name}
      viewer={viewer}
      members={content.members}
      eras={content.eras}
      countdown={countdown}
      when={countdown ? whenText(countdown.targetAt) : null}
      initialTheme={theme}
      serverNow={now}
      wrappedYear={Number(dayKeyInZone(nowDate, KST).slice(0, 4))}
    />
  );
}
