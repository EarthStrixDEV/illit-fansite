import { notFound } from "next/navigation";
import { PreviewReader } from "./PreviewReader";
import type { PreviewOptions } from "./sample-data";

export const metadata = {
  title: "Notice reader preview",
  robots: { index: false },
};

/**
 * Dev-only preview of /fan/schedule-reader with four sample lines and a sample API (no sign-in, no database, no model).
 * `?state=done|failed` opens on a finished or failed reading (default: empty), `?editor=1` shows "Send to /schedule",
 * `?notready=1` shows the "AI is not switched on" notice, `?failread=1` makes the first read fail.
 */
export default async function KitFanNoticePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const params = await searchParams;
  const options: PreviewOptions = {
    state:
      params.state === "done" || params.state === "failed"
        ? params.state
        : "idle",
    editor: params.editor === "1",
    notReady: params.notready === "1",
    failRead: params.failread === "1",
  };
  return <PreviewReader options={options} />;
}
