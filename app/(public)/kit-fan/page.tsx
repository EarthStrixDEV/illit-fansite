import { notFound } from "next/navigation";
import type { HubViewer } from "@/lib/fan/hub-types";
import { PreviewHub } from "./PreviewHub";
import type { PreviewOptions } from "./sample-data";

export const metadata = { title: "Fan hub preview", robots: { index: false } };

// The preview shows the clock it rendered at, so it is never prerendered.
export const dynamic = "force-dynamic";

/**
 * Dev-only preview of /fan with generic sample data and a fake saver.
 * `?viewer=guest|new|error` (default: a signed-in fan on day 42), `?countdown=fallback|none` (default: a sample
 * comeback), `?room=1` shows the waiting-room button, `?empty=1` has no members or releases, `?failsave=1` makes
 * the first save fail.
 */
export default async function KitFanPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const params = await searchParams;
  const viewers: Record<string, HubViewer> = {
    guest: { kind: "guest" },
    new: { kind: "new" },
    error: { kind: "error" },
  };
  const options: PreviewOptions = {
    viewer: (typeof params.viewer === "string" && viewers[params.viewer]) || {
      kind: "member",
      nickname: "Sample fan",
      day: 42,
    },
    countdown:
      params.countdown === "fallback" || params.countdown === "none"
        ? params.countdown
        : "published",
    empty: params.empty === "1",
    room: params.room === "1",
    failSave: params.failsave === "1",
  };
  return <PreviewHub options={options} nowMs={new Date().getTime()} />;
}
