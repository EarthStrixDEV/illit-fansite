import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { NoticeReader } from "@/components/fan/notice/NoticeReader";
import type { NoticeReaderProps } from "@/components/fan/notice/NoticeReader";
import { withUser } from "@/lib/db/client";
import { getLatestJob, getReminderKinds } from "@/lib/fan/notice-queries";
import { requireFanUser } from "@/lib/fan/session";
import { hasRole } from "@/lib/roles";

export async function generateMetadata(): Promise<Metadata> {
  // Fan Club pages are login-gated, so search engines get nothing from them.
  return pageMetadata({
    title: "AI notice reader",
    path: "/fan/schedule-reader",
    description:
      "Drop a Korean schedule notice and get the events in Korean and Thai time, ready for your calendar. An unofficial fan site.",
    noindex: true,
  });
}

// The fan's own readings: rendered per request.
export const dynamic = "force-dynamic";

export default async function ScheduleReaderPage() {
  const user = await requireFanUser("/fan/schedule-reader");

  let initial: NoticeReaderProps["initial"] = null;
  let initialReminders: NoticeReaderProps["initialReminders"] = [];
  try {
    const latest = await withUser(user.id, async (db) => {
      const job = await getLatestJob(db, user.id);
      const kinds =
        job?.state === "done"
          ? await getReminderKinds(db, user.id, job.id)
          : [];
      return { job, kinds };
    });
    const { job } = latest;
    // A job that is still `reading` is not shown: the fan can start again from the page.
    if (job && job.state !== "reading") {
      initial = {
        jobId: job.id,
        phase:
          job.state === "done"
            ? "done"
            : job.state === "failed"
              ? "failed"
              : "queued",
        items: job.items ?? [],
        error: job.error,
        imageUrl: job.imageUrl,
      };
      initialReminders = latest.kinds;
    }
  } catch (e) {
    // No database in local dev, or a hiccup: the reader still works for a new upload.
    console.error("schedule-reader: latest reading unavailable", e);
  }

  return (
    <NoticeReader
      ready={Boolean(
        process.env.BLOB_READ_WRITE_TOKEN &&
        process.env.AI_API_KEY &&
        process.env.AI_MODEL,
      )}
      isEditor={hasRole(user, "editor")}
      initial={initial}
      initialReminders={initialReminders}
    />
  );
}
