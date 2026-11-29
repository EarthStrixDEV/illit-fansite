import type { NoticeApi } from "@/components/fan/notice/api-client";
import { kstToUtcIso, type NoticeItem } from "@/lib/fan/notice-core";

/** Generic sample lines, not a real notice. Times are written in KST and go through the real converter. */
const line = (
  n: number,
  kst: string | null,
  confidence: number,
): NoticeItem => ({
  title_ko: `샘플 일정 ${n}`,
  title_th: `Sample schedule line ${n}`,
  starts_at: kstToUtcIso(kst),
  confidence,
});

export const SAMPLE_ITEMS: NoticeItem[] = [
  line(1, "2030-05-04T17:00", 0.95),
  line(2, "2030-05-04T19:30", 0.9),
  // 00:30 in Korea is 22:30 the day before in Thailand: the card shows the Thai date too.
  line(3, "2030-05-05T00:30", 0.88),
  line(4, null, 0.5),
];

export type PreviewOptions = {
  /** What the reader shows first. */
  state: "idle" | "done" | "failed";
  editor: boolean;
  notReady: boolean;
  /** The first read fails (a second one works). */
  failRead: boolean;
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Answers instead of /api/fan/notice: no network, no database, no model. */
export function sampleApi(options: PreviewOptions): NoticeApi {
  let failed = false;
  return {
    async upload() {
      await wait(500);
      return { ok: true, status: 201, data: { id: "sample-job" } };
    },
    async read() {
      await wait(1400);
      if (options.failRead && !failed) {
        failed = true;
        return {
          ok: true,
          status: 200,
          data: {
            state: "failed",
            error:
              "The AI service couldn't read this image. Try reading again.",
          },
        };
      }
      return {
        ok: true,
        status: 200,
        data: { state: "done", items: SAMPLE_ITEMS },
      };
    },
    async setReminder(_id, _kind, on) {
      await wait(250);
      return { ok: true, status: 200, data: { on, count: 3 } };
    },
    async sendToSchedule() {
      await wait(400);
      return {
        ok: true,
        status: 200,
        data: { created: 3, alreadyThere: 0, skippedNoTime: 1 },
      };
    },
  };
}
